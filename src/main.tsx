import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type FormEvent,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Link,
  useNavigate,
  useParams,
  useSearchParams,
  Navigate,
} from "react-router-dom";
import {
  Search,
  MapPin,
  CalendarDays,
  ArrowRight,
  Plus,
  Bookmark,
  Menu,
  X,
  LogOut,
  PackageSearch,
  HandHeart,
  CheckCircle2,
  MonitorSmartphone,
  KeyRound,
  Wallet,
  Backpack,
  Shirt,
  FileText,
  Watch,
  Package,
  ArrowLeft,
  SlidersHorizontal,
  ShieldCheck,
  UploadCloud,
  Image as ImageIcon,
  LoaderCircle,
  AlertCircle,
  Inbox,
  ScanSearch,
  Trash2,
  Pencil,
  ChevronLeft,
  ChevronRight,
  Download,
  UserRound,
  Check,
  Users,
  LayoutDashboard,
  Smartphone,
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import { api, send, session, storeSession, encodeImage } from "./api";
import {
  categories,
  idOf,
  nameOf,
  formatDate,
  type User,
  type Item,
  type ItemPage,
  type Person,
} from "./types";
import "./styles.css";

const Auth = createContext<{
  user: User | null;
  setUser: (u: User | null) => void;
}>({ user: null, setUser: () => {} });
const useAuth = () => useContext(Auth);
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong.";
const categoryIcons: Record<string, typeof Package> = {
  Electronics: MonitorSmartphone,
  Clothing: Shirt,
  Accessories: Watch,
  Documents: FileText,
  Keys: KeyRound,
  Wallet: Wallet,
  Bag: Backpack,
  Other: Package,
};
function Brand() {
  return (
    <Link to="/" className="brand">
      <span className="brand-symbol">
        <PackageSearch size={24} />
      </span>
      <span>
        campus<span className="brand-accent">find</span>
        <small>LOST & FOUND</small>
      </span>
    </Link>
  );
}
function Header() {
  const { user, setUser } = useAuth(),
    [menu, setMenu] = useState(false),
    navigate = useNavigate();
  const logout = () => {
    setUser(null);
    setMenu(false);
    navigate("/");
  };
  return (
    <header className="site-header">
      <div className="header-inner">
        <Brand />
        <button
          className="icon-btn menu-toggle"
          aria-label={menu ? "Close menu" : "Open menu"}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
        <nav
          className={menu ? "nav open" : "nav"}
          aria-label="Main navigation"
          onClick={() => setMenu(false)}
        >
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/browse">Browse items</NavLink>
          {user && (
            <>
              <NavLink to="/my">My reports</NavLink>
              <NavLink to="/saved">Saved</NavLink>
              {user.role === "admin" && <NavLink to="/admin">Admin</NavLink>}
            </>
          )}
        </nav>
        <div className="header-actions">
          {user ? (
            <>
              <span className="avatar" title={user.name}>
                {user.name.charAt(0).toUpperCase()}
              </span>
              <button
                className="icon-btn"
                title="Sign out"
                aria-label="Sign out"
                onClick={logout}
              >
                <LogOut size={19} />
              </button>
            </>
          ) : (
            <Link className="text-link" to="/login">
              Sign in
            </Link>
          )}
          <Link className="button primary header-report" to="/report">
            <Plus size={18} /> Report item
          </Link>
        </div>
      </div>
    </header>
  );
}
function Footer() {
  return (
    <footer className="footer">
      <div>
        <Brand />
        <p>Helping campus communities reconnect with what matters.</p>
      </div>
      <div className="footer-links">
        <Link to="/browse">Browse reports</Link>
        <Link to="/report">Report an item</Link>
        <span>Built with MERN + TypeScript</span>
      </div>
    </footer>
  );
}
function Empty({
  title,
  detail,
  action,
}: {
  title: string;
  detail: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <Inbox size={40} />
      <h3>{title}</h3>
      <p>{detail}</p>
      {action}
    </div>
  );
}
function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="error-box" role="alert">
      <AlertCircle size={19} />
      <span>{message}</span>
      {retry && (
        <button className="button small secondary" onClick={retry}>
          <RefreshCw size={14} /> Retry
        </button>
      )}
    </div>
  );
}
function Loading() {
  return (
    <div className="loading">
      <LoaderCircle className="spin" size={24} /> Loading…
    </div>
  );
}
function Status({ value }: { value: Item["type"] | Item["status"] }) {
  return (
    <span className={"status " + value}>
      <i />
      {value[0].toUpperCase() + value.slice(1)}
    </span>
  );
}
function ItemImage({ item, large = false }: { item: Item; large?: boolean }) {
  const [broken, setBroken] = useState(false),
    Icon = categoryIcons[item.category] || Package;
  useEffect(() => setBroken(false), [item.image]);
  return (
    <div
      className={
        "item-image category-" +
        item.category.toLowerCase() +
        (large ? " large" : "")
      }
    >
      {item.image && !broken ? (
        <img
          src={item.image}
          alt={item.title}
          loading="lazy"
          onError={() => setBroken(true)}
        />
      ) : (
        <div className="category-visual">
          <Icon size={large ? 90 : 48} strokeWidth={1.2} />
          <span>{item.category}</span>
        </div>
      )}
    </div>
  );
}
function SaveButton({ item }: { item: Item }) {
  const { user, setUser } = useAuth(),
    navigate = useNavigate(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const saved = user?.savedItems?.includes(item._id);
  const toggle = async () => {
    if (!user) {
      navigate("/login?next=/item/" + item._id);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await api<{ savedItems: string[] }>(
        "/items/" + item._id + "/save",
        send("POST"),
      );
      setUser({ ...user, savedItems: r.savedItems });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button
        aria-label={saved ? "Remove saved item" : "Save item"}
        title={saved ? "Remove from saved" : "Save item"}
        className={"save-btn " + (saved ? "is-saved" : "")}
        onClick={toggle}
        disabled={busy}
      >
        <Bookmark size={19} fill={saved ? "currentColor" : "none"} />
      </button>
      {error && (
        <span className="save-error" role="alert">
          {error}
        </span>
      )}
    </>
  );
}
function ItemCard({ item }: { item: Item }) {
  return (
    <article className="item-card">
      <div className="image-wrap">
        <Link to={"/item/" + item._id}>
          <ItemImage item={item} />
        </Link>
        <div className="image-status">
          <Status value={item.type} />
        </div>
        <SaveButton item={item} />
      </div>
      <div className="card-content">
        <div className="card-meta">
          <span>{item.category}</span>
          {item.status !== "open" && <Status value={item.status} />}
        </div>
        <Link to={"/item/" + item._id} className="card-title">
          {item.title}
        </Link>
        <p className="card-desc">{item.description}</p>
        <div className="item-meta">
          <MapPin size={15} />
          <span>{item.location}</span>
        </div>
        <div className="item-meta">
          <CalendarDays size={15} />
          <span>{formatDate(item.date)}</span>
        </div>
        <div className="card-bottom">
          <span>
            {item.reward ? "Reward: " + item.reward : nameOf(item.reportedBy)}
          </span>
          <Link to={"/item/" + item._id} aria-label={"View " + item.title}>
            View details <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </article>
  );
}
function Grid({ items }: { items: Item[] }) {
  return (
    <div className="items-grid">
      {items.map((item) => (
        <ItemCard key={item._id} item={item} />
      ))}
    </div>
  );
}
function useLoad<T>(path: string, enabled = true) {
  const [data, setData] = useState<T>(),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((x) => x + 1), []);
  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    api<T>(path)
      .then((r) => {
        if (active) setData(r);
      })
      .catch((e) => {
        if (active) setError(errorText(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [path, enabled, nonce]);
  return { data, loading, error, reload, setData };
}
function InstallButton() {
  const [prompt, setPrompt] = useState<
      Event & {
        prompt?: () => Promise<void>;
        userChoice?: Promise<{ outcome: string }>;
      }
    >(),
    [help, setHelp] = useState(false);
  useEffect(() => {
    const listener = (event: Event) => {
      event.preventDefault();
      setPrompt(event);
    };
    window.addEventListener("beforeinstallprompt", listener);
    return () => window.removeEventListener("beforeinstallprompt", listener);
  }, []);
  const isInstalled = window.matchMedia(
    "(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)",
  ).matches;

  const isAndroidApp = document.referrer.startsWith("android-app://");

  if (isInstalled || isAndroidApp) return null;
  return (
    <div className="install-wrapper">
      <button
        className="button secondary"
        onClick={async () => {
          if (prompt?.prompt) {
            await prompt.prompt();
            await prompt.userChoice;
            setPrompt(undefined);
          } else setHelp(!help);
        }}
      >
        <Smartphone size={17} /> Install app
      </button>
      {help && (
        <div className="install-help">
          On a supported mobile browser, open its menu and select “Install app”
          or “Add to Home screen”. Installation requires an HTTPS deployment.
        </div>
      )}
    </div>
  );
}
function Browse({ home = false }: { home?: boolean }) {
  const [params, setParams] = useSearchParams(),
    navigate = useNavigate();
  const type = params.get("type") || "",
    category = params.get("category") || "",
    sort = params.get("sort") || "newest",
    search = params.get("search") || "",
    page = Math.max(1, Number(params.get("page") || 1) || 1);
  const [query, setQuery] = useState(search);
  useEffect(() => setQuery(search), [search]);
  const path =
    "/items?" +
    new URLSearchParams({ type, category, sort, search, page: String(page) });
  const { data, loading, error, reload } = useLoad<ItemPage>(path),
    stats = useLoad<{ lost: number; found: number; resolved: number }>(
      "/items/stats",
    );
  function change(p: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(p)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in p)) next.delete("page");
    setParams(next);
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (home) navigate("/browse?" + new URLSearchParams({ search: query }));
    else change({ search: query });
  }
  return (
    <main className="container">
      {home && (
        <section className="hero">
          <div className="hero-content">
            <span className="hero-label">
              <span /> CAMPUS COMMUNITY
            </span>
            <h1>
              Lost something?
              <br />
              <em>Let's bring it home.</em>
            </h1>
            <p>
              One place to report lost belongings, discover found items and
              reconnect with their owners.
            </p>
            <form className="hero-search" onSubmit={submit}>
              <Search size={22} />
              <input
                aria-label="Search items"
                placeholder="Search items, places, or keywords"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button className="button primary">
                Search <ArrowRight size={17} />
              </button>
            </form>
            <div className="hero-links">
              <Link to="/report?type=lost">
                <Search size={16} /> I lost something
              </Link>
              <Link to="/report?type=found">
                <HandHeart size={17} /> I found something
              </Link>
            </div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="art-ring ring-1" />
            <div className="art-ring ring-2" />
            <div className="art-ring ring-3" />
            <div className="art-card art-back">
              <span className="art-dot">
                <MapPin size={28} />
              </span>
              <div className="art-line" />
              <div className="art-line short" />
            </div>
            <div className="art-card art-front">
              <div className="art-check">
                <CheckCircle2 size={56} strokeWidth={1.5} />
              </div>
              <div className="art-line" />
              <div className="art-line short" />
              <span className="art-chip">
                <Check size={13} /> Returned
              </span>
            </div>
            <div className="float-key">
              <KeyRound size={35} strokeWidth={1.6} />
            </div>
            <div className="float-bag">
              <Backpack size={35} strokeWidth={1.6} />
            </div>
          </div>
        </section>
      )}
      {home && (
        <div className="stats-row">
          {[
            {
              icon: ScanSearch,
              label: "Open lost reports",
              value: stats.data?.lost,
              tone: "peach",
            },
            {
              icon: HandHeart,
              label: "Open found reports",
              value: stats.data?.found,
              tone: "green",
            },
            {
              icon: CheckCircle2,
              label: "Successful returns",
              value: stats.data?.resolved,
              tone: "blue",
            },
          ].map(({ icon: Icon, label, value, tone }) => (
            <div className="stat" key={label}>
              <div className={"stat-icon " + tone}>
                <Icon size={23} />
              </div>
              <div>
                <b>{value ?? "—"}</b>
                <span>{label}</span>
              </div>
            </div>
          ))}
          <div className="stat install-stat">
            <InstallButton />
          </div>
        </div>
      )}
      <section className="browse-section">
        <div className="section-heading">
          <div>
            <h1 className={home ? "section-title" : "page-heading"}>
              {home ? "Recent reports" : "Browse lost & found"}
            </h1>
            <p>
              {home
                ? "Explore the latest reports from our community."
                : "Find an item by category, keyword or location."}
            </p>
          </div>
          <Link to="/report" className="button primary">
            <Plus size={18} /> Report item
          </Link>
        </div>
        <div className="filters">
          <div className="tab-row" role="group" aria-label="Filter by type">
            {[
              ["", "All items"],
              ["lost", "Lost"],
              ["found", "Found"],
            ].map(([v, label]) => (
              <button
                key={label}
                onClick={() => change({ type: v })}
                className={type === v ? "tab selected" : "tab"}
              >
                {label}
              </button>
            ))}
          </div>
          <form className="filter-search" onSubmit={submit}>
            <Search size={17} />
            <input
              aria-label="Search reports"
              placeholder="Search reports…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button aria-label="Apply search" className="icon-btn">
              <ArrowRight size={16} />
            </button>
          </form>
          <label className="select-wrap">
            <SlidersHorizontal size={16} />
            <select
              aria-label="Category"
              value={category}
              onChange={(e) => change({ category: e.target.value })}
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <select
            aria-label="Sort order"
            value={sort}
            onChange={(e) => change({ sort: e.target.value })}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorBox message={error} retry={reload} />
        ) : data?.items.length ? (
          <>
            <div className="result-line">
              {data.total} {data.total === 1 ? "report" : "reports"} found
              {(type || category || search) && (
                <button
                  className="text-button"
                  onClick={() => {
                    setParams({});
                    setQuery("");
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
            <Grid items={data.items} />
            {data.total > data.limit && (
              <div className="pagination">
                <button
                  className="button secondary"
                  disabled={page <= 1}
                  onClick={() => change({ page: String(page - 1) })}
                >
                  <ChevronLeft size={17} /> Previous
                </button>
                <span>
                  Page {page} of {Math.ceil(data.total / data.limit)}
                </span>
                <button
                  className="button secondary"
                  disabled={page >= Math.ceil(data.total / data.limit)}
                  onClick={() => change({ page: String(page + 1) })}
                >
                  Next <ChevronRight size={17} />
                </button>
              </div>
            )}
          </>
        ) : (
          <Empty
            title="No reports found"
            detail="Try a different keyword or category, or be the first to report an item."
            action={
              <Link className="button primary" to="/report">
                Create a report <ArrowRight size={17} />
              </Link>
            }
          />
        )}
      </section>
      {home && (
        <section className="how">
          <h2>How CampusFind works</h2>
          <div className="steps">
            {[
              [
                FileText,
                "Report it",
                "Add details about a lost or found item.",
              ],
              [
                ScanSearch,
                "Find a match",
                "Search reports and connect with the reporter.",
              ],
              [
                HandHeart,
                "Return it",
                "Confirm the handover together and close the report.",
              ],
            ].map(([Icon, title, desc], i) => {
              const I = Icon as typeof FileText;
              return (
                <div key={i}>
                  <span className="step-icon">
                    <I size={24} />
                  </span>
                  <h3>{title as string}</h3>
                  <p>{desc as string}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
function Guard({
  children,
  admin = false,
}: {
  children: ReactNode;
  admin?: boolean;
}) {
  const { user } = useAuth();
  return !user ? (
    <Navigate
      to={
        "/login?next=" + encodeURIComponent(location.pathname + location.search)
      }
      replace
    />
  ) : admin && user.role !== "admin" ? (
    <Navigate to="/" replace />
  ) : (
    <>{children}</>
  );
}
function AuthPage({ register = false }: { register?: boolean }) {
  const { user, setUser } = useAuth(),
    [params] = useSearchParams(),
    navigate = useNavigate(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const next = params.get("next");
  const destination =
    next?.startsWith("/") && !next.startsWith("//") ? next : "/";
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const f = Object.fromEntries(new FormData(e.currentTarget));
    if (register && f.password !== f.confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const u = await api<User>(
        "/auth/" + (register ? "register" : "login"),
        send("POST", f),
      );
      setUser(u);
      navigate(
        u.role === "admin" && destination === "/" ? "/admin" : destination,
        { replace: true },
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  if (user) return <Navigate to={destination} replace />;
  return (
    <main className="container auth-layout">
      <section className="auth-side">
        <span className="brand-symbol">
          <PackageSearch size={30} />
        </span>
        <h1>
          Find it.
          <br />
          Return it.
          <br />
          <em>Reconnect.</em>
        </h1>
        <p>A little kindness makes a big difference on campus.</p>
        <div className="auth-decoration">
          <HandHeart size={115} strokeWidth={1} />
        </div>
      </section>
      <section className="form-panel auth-form">
        <Link to="/" className="back">
          <ArrowLeft size={16} /> Back to home
        </Link>
        <h1>{register ? "Create your account" : "Welcome back"}</h1>
        <p>
          {register
            ? "Join the campus lost and found community."
            : "Sign in to report, claim and save items."}
        </p>
        {error && <ErrorBox message={error} />}
        <form onSubmit={submit} className="field-list">
          {register && (
            <label>
              Full name
              <input
                name="name"
                placeholder="Your name"
                maxLength={80}
                required
                autoComplete="name"
              />
            </label>
          )}
          <label>
            Email address
            <input
              name="email"
              type="email"
              placeholder="you@example.com"
              required
              autoComplete="email"
            />
          </label>
          {register && (
            <label>
              Phone number (optional)
              <input
                name="phone"
                type="tel"
                placeholder="Contact number"
                autoComplete="tel"
              />
            </label>
          )}
          <label>
            Password
            <input
              name="password"
              type="password"
              minLength={register ? 8 : 1}
              required
              placeholder={
                register ? "At least 8 characters" : "Enter your password"
              }
              autoComplete={register ? "new-password" : "current-password"}
            />
          </label>
          {register && (
            <label>
              Confirm password
              <input
                name="confirm"
                type="password"
                required
                autoComplete="new-password"
              />
            </label>
          )}
          <button className="button primary full" disabled={busy}>
            {busy ? <LoaderCircle className="spin" size={18} /> : null}
            {register ? "Create account" : "Sign in"}
            <ArrowRight size={17} />
          </button>
        </form>
        <p className="auth-alt">
          {register ? "Already have an account?" : "New to CampusFind?"}{" "}
          <Link
            to={
              (register ? "/login" : "/register") +
              (next ? "?next=" + encodeURIComponent(next) : "")
            }
          >
            {register ? "Sign in" : "Create account"}
          </Link>
        </p>
      </section>
    </main>
  );
}
function ReportForm({ editing }: { editing?: boolean }) {
  const { id } = useParams(),
    [params] = useSearchParams();
  const load = useLoad<Item>("/items/" + id, !!editing && !!id);
  if (editing && load.loading)
    return (
      <main className="container">
        <Loading />
      </main>
    );
  if (editing && load.error)
    return (
      <main className="container">
        <ErrorBox message={load.error} />
      </main>
    );
  return (
    <ReportFields
      key={id || "new"}
      initial={editing ? load.data : undefined}
      defaultType={params.get("type") === "found" ? "found" : "lost"}
    />
  );
}
function ReportFields({
  initial,
  defaultType,
}: {
  initial?: Item;
  defaultType: "lost" | "found";
}) {
  const navigate = useNavigate(),
    [type, setType] = useState(initial?.type || defaultType),
    [image, setImage] = useState<string | undefined>(),
    [imgBusy, setImgBusy] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const preview = image === undefined ? initial?.image : image;
  async function upload(file?: File) {
    if (!file) return;
    setImgBusy(true);
    setError("");
    try {
      setImage(await encodeImage(file));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setImgBusy(false);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const fields = {
      ...Object.fromEntries(new FormData(e.currentTarget)),
      type,
      ...(image === undefined ? {} : { image }),
    };
    delete (fields as Record<string, unknown>).file;
    try {
      const item = await api<Item>(
        "/items" + (initial ? "/" + initial._id : ""),
        send(initial ? "PUT" : "POST", fields),
      );
      navigate("/item/" + item._id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="container narrow">
      <Link className="back" to={initial ? "/item/" + initial._id : "/browse"}>
        <ArrowLeft size={16} /> Back to reports
      </Link>
      <div className="section-heading">
        <div>
          <h1 className="page-heading">
            {initial ? "Edit report" : "Report an item"}
          </h1>
          <p>
            Provide the details that could help someone find their belongings.
          </p>
        </div>
      </div>
      <form className="form-panel field-list" onSubmit={submit}>
        <label>What happened?</label>
        <div className="type-choice">
          {(["lost", "found"] as const).map((t) => (
            <button
              key={t}
              type="button"
              disabled={initial?.status === "claimed"}
              className={"choice " + (t === type ? "active" : "")}
              onClick={() => setType(t)}
            >
              {t === "lost" ? <Search /> : <HandHeart />}
              <strong>I {t} an item</strong>
              <span>
                {t === "lost"
                  ? "I am looking for my belongings"
                  : "I have found someone’s belongings"}
              </span>
            </button>
          ))}
        </div>
        {error && <ErrorBox message={error} />}
        <div className="field-grid">
          <label>
            Item title
            <input
              name="title"
              maxLength={100}
              defaultValue={initial?.title}
              required
              placeholder="e.g. Black backpack"
            />
          </label>
          <label>
            Category
            <select name="category" defaultValue={initial?.category || "Other"}>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Description
          <textarea
            name="description"
            required
            maxLength={1000}
            defaultValue={initial?.description}
            rows={4}
            placeholder="Describe color, brand, or distinguishing features."
          />
        </label>
        <div className="field-grid">
          <label>
            Location
            <input
              name="location"
              required
              maxLength={120}
              defaultValue={initial?.location}
              placeholder="e.g. Library, second floor"
            />
          </label>
          <label>
            Date
            <input
              type="date"
              name="date"
              required
              defaultValue={
                initial?.date?.slice(0, 10) ||
                new Date().toISOString().slice(0, 10)
              }
              max={new Date().toISOString().slice(0, 10)}
            />
          </label>
        </div>
        {type === "lost" && (
          <label>
            Reward (optional)
            <input
              name="reward"
              maxLength={100}
              defaultValue={initial?.reward}
              placeholder="e.g. ₹200"
            />
          </label>
        )}
        <label>
          Collection location (private, optional)
          <input
            name="venueOfCollection"
            maxLength={160}
            defaultValue={initial?.venueOfCollection}
            placeholder="Safe public meeting place"
          />
        </label>
        <label>
          Collection instructions (private, optional)
          <textarea
            name="internalMessage"
            maxLength={500}
            rows={2}
            defaultValue={initial?.internalMessage}
            placeholder="Only visible to the reporter, claimant and admin."
          />
        </label>
        <label>Item photo (optional)</label>
        <div className="upload-area">
          {preview ? (
            <div className="upload-preview">
              <img src={preview} alt="Item preview" />
              <button
                type="button"
                className="button secondary small"
                onClick={() => setImage("")}
              >
                <X size={15} /> Remove
              </button>
            </div>
          ) : (
            <label className="upload-label">
              {imgBusy ? (
                <LoaderCircle className="spin" />
              ) : (
                <UploadCloud size={30} />
              )}
              <strong>Choose a photo</strong>
              <small>JPG, PNG, WEBP · compressed automatically</small>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => upload(e.target.files?.[0])}
              />
            </label>
          )}
        </div>
        <div className="form-actions">
          <Link
            to={initial ? "/item/" + initial._id : "/browse"}
            className="button secondary"
          >
            Cancel
          </Link>
          <button className="button primary" disabled={busy || imgBusy}>
            {busy ? <LoaderCircle className="spin" size={17} /> : null}
            {initial ? "Save changes" : "Publish report"}
            <ArrowRight size={17} />
          </button>
        </div>
      </form>
    </main>
  );
}
function ItemDetail() {
  const { id } = useParams(),
    { user } = useAuth(),
    navigate = useNavigate(),
    load = useLoad<Item>("/items/" + id),
    [notice, setNotice] = useState(""),
    [actionError, setActionError] = useState(""),
    [busy, setBusy] = useState(false);
  const item = load.data,
    owner = !!item && idOf(item.reportedBy) === user?._id,
    claimer = !!item && idOf(item.claimedBy) === user?._id,
    admin = user?.role === "admin";
  const matches = useLoad<{ item: Item; score: number }[]>(
    "/items/" + id + "/matches",
    !!item && (owner || claimer || admin) && item.status === "open",
  );
  async function action(path: string, method = "POST", confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      const r = await api<{ message?: string; resolved?: boolean }>(
        "/items/" + id + path,
        send(method),
      );
      if (method === "DELETE") {
        navigate("/my");
        return;
      }
      setNotice(
        r.resolved
          ? "Both parties confirmed. Item marked as resolved."
          : path === "/claim"
            ? "Claim requested. Contact the reporter to arrange a return."
            : path === "/confirm"
              ? "Confirmation saved. Waiting for the other participant."
              : "Claim cancelled.",
      );
      load.reload();
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  if (load.loading)
    return (
      <main className="container">
        <Loading />
      </main>
    );
  if (load.error || !item)
    return (
      <main className="container">
        <ErrorBox
          message={load.error || "Item not found."}
          retry={load.reload}
        />
      </main>
    );
  const reporter = typeof item.reportedBy === "string" ? null : item.reportedBy,
    claimant = typeof item.claimedBy === "string" ? null : item.claimedBy;
  return (
    <main className="container detail-page">
      <Link className="back" to="/browse">
        <ArrowLeft size={17} /> Browse reports
      </Link>
      <div className="detail-grid">
        <div>
          <div className="detail-photo">
            <ItemImage item={item} large />
            <SaveButton item={item} />
          </div>
          <section className="form-panel summary-panel">
            <h2>Description</h2>
            <p>{item.description}</p>
            <div className="detail-facts">
              <span>
                <MapPin size={19} />
                <div>
                  <small>Location</small>
                  <b>{item.location}</b>
                </div>
              </span>
              <span>
                <CalendarDays size={19} />
                <div>
                  <small>Date</small>
                  <b>{formatDate(item.date)}</b>
                </div>
              </span>
              <span>
                <Package size={19} />
                <div>
                  <small>Category</small>
                  <b>{item.category}</b>
                </div>
              </span>
              {item.reward && (
                <span>
                  <HandHeart size={19} />
                  <div>
                    <small>Reward</small>
                    <b>{item.reward}</b>
                  </div>
                </span>
              )}
            </div>
          </section>
        </div>
        <aside>
          <section className="form-panel detail-info">
            <div className="badge-row">
              <Status value={item.type} />
              <Status value={item.status} />
            </div>
            <h1>{item.title}</h1>
            <div className="reporter">
              <span className="avatar">
                {nameOf(item.reportedBy).charAt(0)}
              </span>
              <div>
                <small>Reported by</small>
                <b>{nameOf(item.reportedBy)}</b>
              </div>
            </div>
            {(owner || claimer || admin) && (
              <div className="contact">
                <b>Collection details</b>
                {reporter?.email && (
                  <p>
                    Reporter:{" "}
                    <a href={"mailto:" + reporter.email}>{reporter.email}</a>
                  </p>
                )}
                {reporter?.phone && <p>Phone: {reporter.phone}</p>}
                {claimant?.email && (
                  <p>
                    Claimant:{" "}
                    <a href={"mailto:" + claimant.email}>{claimant.email}</a>
                  </p>
                )}
                {claimant?.phone && <p>Claimant phone: {claimant.phone}</p>}
                {item.venueOfCollection && (
                  <p>Meet at: {item.venueOfCollection}</p>
                )}
                {item.internalMessage && <p>{item.internalMessage}</p>}
              </div>
            )}
            {actionError && <ErrorBox message={actionError} />}{" "}
            {notice && (
              <div className="success-box" role="status">
                <CheckCircle2 size={17} />
                {notice}
              </div>
            )}
            {item.status === "open" && !owner && (
              <button
                className="button primary full"
                disabled={busy}
                onClick={() =>
                  action(
                    "/claim",
                    "POST",
                    "Claim this report and share your contact details with the reporter?",
                  )
                }
              >
                <HandHeart size={19} />{" "}
                {item.type === "found"
                  ? "Claim this item"
                  : "I found this item"}
              </button>
            )}
            {item.status === "claimed" && (owner || claimer || admin) && (
              <div className="claim-progress">
                <h3>Return confirmation</h3>
                <p>
                  <CheckCircle2
                    color={item.reporterConfirmed ? "#23816e" : "#aab1b2"}
                  />{" "}
                  Reporter {item.reporterConfirmed ? "confirmed" : "pending"}
                </p>
                <p>
                  <CheckCircle2
                    color={item.claimerConfirmed ? "#23816e" : "#aab1b2"}
                  />{" "}
                  Claimant {item.claimerConfirmed ? "confirmed" : "pending"}
                </p>
                {(owner || claimer) && (
                  <button
                    className="button primary full"
                    disabled={
                      busy ||
                      (owner ? item.reporterConfirmed : item.claimerConfirmed)
                    }
                    onClick={() =>
                      action(
                        "/confirm",
                        "POST",
                        "Confirm only after the item has actually been returned.",
                      )
                    }
                  >
                    Confirm handover
                  </button>
                )}
                <button
                  className="button secondary full"
                  disabled={busy}
                  onClick={() =>
                    action("/cancel-claim", "POST", "Reopen this report?")
                  }
                >
                  Cancel claim
                </button>
              </div>
            )}
            {item.status === "resolved" && (
              <div className="success-box">
                <CheckCircle2 size={20} /> Returned successfully
              </div>
            )}
            {(owner || admin) && (
              <div className="owner-actions">
                {item.status !== "resolved" && (
                  <Link className="button secondary" to={"/edit/" + id}>
                    <Pencil size={16} /> Edit
                  </Link>
                )}
                <button
                  className="button danger"
                  disabled={busy}
                  onClick={() =>
                    action("", "DELETE", "Permanently delete this report?")
                  }
                >
                  <Trash2 size={16} /> Delete
                </button>
              </div>
            )}
            <div className="safety-note">
              <ShieldCheck size={20} />
              <span>
                Meet in a public campus location. Contact information is only
                shared with claim participants.
              </span>
            </div>
          </section>
        </aside>
      </div>
      {(owner || claimer || admin) && item.status === "open" && (
        <section className="match-section">
          <div className="section-heading">
            <div>
              <h2>Suggested matches</h2>
              <p>
                Based on category, keywords, location and date. Verify ownership
                manually.
              </p>
            </div>
            <ScanSearch size={25} />
          </div>
          {matches.loading ? (
            <Loading />
          ) : matches.error ? (
            <ErrorBox message={matches.error} retry={matches.reload} />
          ) : matches.data?.length ? (
            <div className="items-grid">
              {matches.data.map((m) => (
                <div className="match-card" key={m.item._id}>
                  <span className="match-score">
                    {m.score}% rule-based match
                  </span>
                  <ItemCard item={m.item} />
                </div>
              ))}
            </div>
          ) : (
            <Empty
              title="No suggested matches yet"
              detail="Check again as new reports are submitted."
            />
          )}
        </section>
      )}
    </main>
  );
}
function Personal({ saved = false }: { saved?: boolean }) {
  const load = useLoad<Item[]>(saved ? "/items/saved" : "/items/my"),
    { user } = useAuth(),
    [filter, setFilter] = useState("all");
  useEffect(() => {
    if (saved) load.reload();
  }, [user?.savedItems?.join(",")]);
  const items = (load.data || []).filter(
    (x) => filter === "all" || x.status === filter,
  );
  return (
    <main className="container personal-page">
      <div className="section-heading">
        <div>
          <h1 className="page-heading">
            {saved ? "Saved items" : "My reports"}
          </h1>
          <p>
            {saved
              ? "Keep track of reports you want to revisit."
              : "Manage reports, claims and returned items."}
          </p>
        </div>
        <Link className="button primary" to={saved ? "/browse" : "/report"}>
          {saved ? <Search size={18} /> : <Plus size={18} />}{" "}
          {saved ? "Browse items" : "New report"}
        </Link>
      </div>
      {!saved && (
        <div className="tab-row personal-tabs">
          {["all", "open", "claimed", "resolved"].map((x) => (
            <button
              className={"tab " + (filter === x ? "selected" : "")}
              key={x}
              onClick={() => setFilter(x)}
            >
              {x[0].toUpperCase() + x.slice(1)}
            </button>
          ))}
        </div>
      )}
      {load.loading ? (
        <Loading />
      ) : load.error ? (
        <ErrorBox message={load.error} retry={load.reload} />
      ) : items.length ? (
        <Grid items={items} />
      ) : (
        <Empty
          title={saved ? "Nothing saved yet" : "No matching reports"}
          detail={
            saved
              ? "Save items using the bookmark icon to revisit them later."
              : "Your reports and claims will appear here."
          }
          action={
            <Link className="button secondary" to="/browse">
              Browse items
            </Link>
          }
        />
      )}
    </main>
  );
}
function Admin() {
  const stats = useLoad<Record<string, number>>("/admin/stats"),
    users = useLoad<User[]>("/admin/users"),
    items = useLoad<Item[]>("/admin/items"),
    [tab, setTab] = useState<"items" | "users">("items"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function remove(id: string) {
    if (
      !window.confirm(
        "Permanently delete this " +
          (tab === "users" ? "user and their reports" : "report") +
          "?",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await api("/admin/" + tab + "/" + id, send("DELETE"));
      stats.reload();
      users.reload();
      items.reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="container personal-page">
      <div className="section-heading">
        <div>
          <h1 className="page-heading">
            <LayoutDashboard size={30} /> Admin dashboard
          </h1>
          <p>Monitor activity and moderate campus reports.</p>
        </div>
      </div>
      {stats.error ? (
        <ErrorBox message={stats.error} retry={stats.reload} />
      ) : stats.loading ? (
        <Loading />
      ) : (
        <div className="admin-stats">
          {[
            ["totalUsers", "Members"],
            ["totalItems", "Reports"],
            ["openItems", "Open"],
            ["claimedItems", "Claimed"],
            ["resolvedItems", "Resolved"],
          ].map(([key, label]) => (
            <div className="stat" key={key}>
              <div>
                <b>{stats.data?.[key] ?? 0}</b>
                <span>{label}</span>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="tab-row personal-tabs">
        <button
          className={"tab " + (tab === "items" ? "selected" : "")}
          onClick={() => setTab("items")}
        >
          <Package size={17} /> Reports
        </button>
        <button
          className={"tab " + (tab === "users" ? "selected" : "")}
          onClick={() => setTab("users")}
        >
          <Users size={17} /> Members
        </button>
      </div>
      {error && <ErrorBox message={error} />}
      <div className="form-panel table-scroll">
        {tab === "items" ? (
          items.loading ? (
            <Loading />
          ) : items.error ? (
            <ErrorBox message={items.error} retry={items.reload} />
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Reporter</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {items.data?.map((i) => (
                  <tr key={i._id}>
                    <td>
                      <Link to={"/item/" + i._id}>{i.title}</Link>
                    </td>
                    <td>{i.category}</td>
                    <td>
                      <Status value={i.status} />
                    </td>
                    <td>{nameOf(i.reportedBy)}</td>
                    <td>
                      <button
                        className="button danger small"
                        disabled={busy}
                        onClick={() => remove(i._id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : users.loading ? (
          <Loading />
        ) : users.error ? (
          <ErrorBox message={users.error} retry={users.reload} />
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.data?.map((u) => (
                <tr key={u._id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.role}</td>
                  <td>
                    {u.role !== "admin" && (
                      <button
                        className="button danger small"
                        disabled={busy}
                        onClick={() => remove(u._id)}
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
function App() {
  const [user, setU] = useState<User | null>(() => session());
  const setUser = useCallback((u: User | null) => {
    storeSession(u);
    setU(u);
  }, []);
  useEffect(() => {
    const listener = () => setUser(null);
    window.addEventListener("campusfind:logout", listener);
    return () => window.removeEventListener("campusfind:logout", listener);
  }, [setUser]);
  useEffect(() => {
    if (!user) return;
    api<Omit<User, "token">>("/auth/me")
      .then((u) => setUser({ ...u, token: user.token }))
      .catch(() => {});
  }, [user?.token, setUser]);
  return (
    <Auth.Provider value={{ user, setUser }}>
      <BrowserRouter>
        <Header />
        <Routes>
          <Route path="/" element={<Browse key="home" home />} />
          <Route path="/browse" element={<Browse key="browse" />} />
          <Route path="/login" element={<AuthPage />} />
          <Route path="/register" element={<AuthPage register />} />
          <Route
            path="/report"
            element={
              <Guard>
                <ReportForm />
              </Guard>
            }
          />
          <Route
            path="/edit/:id"
            element={
              <Guard>
                <ReportForm editing />
              </Guard>
            }
          />
          <Route
            path="/item/:id"
            element={
              <Guard>
                <ItemDetail />
              </Guard>
            }
          />
          <Route
            path="/my"
            element={
              <Guard>
                <Personal key="my" />
              </Guard>
            }
          />
          <Route
            path="/saved"
            element={
              <Guard>
                <Personal key="saved" saved />
              </Guard>
            }
          />
          <Route
            path="/admin"
            element={
              <Guard admin>
                <Admin />
              </Guard>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Footer />
      </BrowserRouter>
    </Auth.Provider>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  window.addEventListener("load", () =>
    navigator.serviceWorker.register("/sw.js").catch(console.warn),
  );
