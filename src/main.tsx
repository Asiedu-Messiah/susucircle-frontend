import { StrictMode, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  Activity, ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, Bell, BookOpen, CalendarDays,
  ChartNoAxesCombined, Check, ChevronDown, CircleDollarSign, CircleHelp, Coins, Copy, CreditCard,
  Eye, EyeOff, HandCoins, Home, ImagePlus, LogOut, Menu, PiggyBank, Plus, Search, Settings, ShieldCheck,
  Trash2, TrendingDown, TrendingUp, Trophy, Users, X,
} from "lucide-react";
import {
  ApiError, api, type Circle, type CircleInput, type Contribution, type ContributionStatus,
  type Frequency, type InboxNotification, type Member, type Payout, type PlatformCircle,
  type PlatformOverview, type PlatformUser, type PlatformUserReport, type User,
} from "./api";
import "./styles.css";

type Route = {
  page: "welcome" | "login" | "register" | "forgot" | "dashboard" | "circles" | "createCircle"
    | "joinCircle" | "circle" | "addMembers" | "transactions" | "notifications" | "settings"
    | "platformAdmin" | "help" | "privacyPolicy" | "terms" | "paymentMethods" | "profile" | "success" | "error"
    | "resetPassword" | "paymentReturn";
  id?: string;
  token?: string;
  reference?: string;
};
type Notice = { kind: "success" | "error"; message: string };
type CircleTab = "overview" | "contributions" | "payouts" | "members";
type PlatformSection = "overview" | "users" | "userReport" | "circles" | "payments" | "audit";
type PlatformAdminAction =
  | { kind: "user"; user: PlatformUser; status: "active" | "suspended" }
  | { kind: "circle"; circle: PlatformCircle; status: "active" | "archived" };

function routeFromHash(): Route {
  const hash = window.location.hash.replace(/^#\/?/, "");
  const [pathname, query = ""] = hash.split("?", 2);
  const parts = pathname.split("/").filter(Boolean);
  const params = new URLSearchParams(`${query}&${window.location.search.replace(/^\?/, "")}`);
  const paymentReference = (params.get("reference") ?? params.get("trxref") ?? "").split(/[?&]/)[0] ?? "";
  if (!parts.length) return { page: "welcome" };
  if (parts[0] === "register") return { page: "register" };
  if (parts[0] === "forgot-password") return { page: "forgot" };
  if (parts[0] === "reset-password") return { page: "resetPassword", token: params.get("token") ?? "" };
  if (parts[0] === "payment-return") return { page: "paymentReturn", reference: paymentReference };
  if (parts[0] === "circles" && parts[1] === "new") return { page: "createCircle" };
  if (parts[0] === "circles" && parts[1] === "join") return { page: "joinCircle" };
  if (parts[0] === "circles") return { page: "circles" };
  if (parts[0] === "transactions") return { page: "transactions" };
  if (parts[0] === "notifications") return { page: "notifications" };
  if (parts[0] === "platform-admin") return { page: "platformAdmin" };
  if (parts[0] === "settings") return { page: "settings" };
  if (parts[0] === "help") return { page: "help" };
  if (parts[0] === "privacy-policy") return { page: "privacyPolicy" };
  if (parts[0] === "terms-and-conditions") return { page: "terms" };
  if (parts[0] === "payment-methods") return { page: "paymentMethods" };
  if (parts[0] === "success") return { page: "success", id: parts[1] };
  if (parts[0] === "error") return { page: "error" };
  if (parts[0] === "circle" && parts[1] && parts[2] === "invite") return { page: "addMembers", id: decodeURIComponent(parts[1]) };
  if (parts[0] === "circle" && parts[1]) return { page: "circle", id: decodeURIComponent(parts[1]) };
  if (parts[0] === "profile") return { page: "profile" };
  if (parts[0] === "dashboard") return { page: "dashboard" };
  if (parts[0] === "login") return { page: "login" };
  return { page: "welcome" };
}

function go(path: string) {
  window.location.hash = `/${path.replace(/^\/+/, "")}`;
}

function money(pesewas: number) {
  return new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS" }).format(pesewas / 100);
}

function frequencyLabel(frequency: Frequency) {
  if (frequency === "biweekly") return "Every 2 weeks";
  return frequency === "weekly" ? "Every week" : "Every month";
}

function prettyDate(date: string) {
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? date : new Intl.DateTimeFormat("en-GH", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Accra",
  }).format(parsed);
}

function reportDateInput(daysAgo = 0) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("");
}

function errorText(error: unknown) {
  if (error instanceof ApiError) {
    const details = error.details?.map((detail) => `${detail.field}: ${detail.message}`).join("; ");
    return details ? `${error.message} — ${details}` : error.message;
  }
  return "Something went wrong. Please try again.";
}

function App() {
  const [route, setRoute] = useState<Route>(() => routeFromHash());
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(Boolean(sessionStorage.getItem("susucircle-token")));
  const [bootError, setBootError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);

  const notify = useCallback((message: string, kind: Notice["kind"] = "success") => {
    setNotice({ message, kind });
    window.setTimeout(() => setNotice(null), 4200);
  }, []);

  const loadSession = useCallback(async () => {
    if (!sessionStorage.getItem("susucircle-token")) {
      setUser(null);
      setBooting(false);
      setBootError("");
      return;
    }
    setBooting(true);
    setBootError("");
    try {
      const { user: currentUser } = await api.getMe();
      setUser(currentUser);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setUser(null);
      } else {
        setBootError(errorText(error));
      }
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    const handleHash = () => setRoute(routeFromHash());
    const handleSignedOut = () => {
      setUser(null);
      go("login");
      notify("Your session ended. Please sign in again.", "error");
    };
    window.addEventListener("hashchange", handleHash);
    window.addEventListener("susucircle:signed-out", handleSignedOut);
    void loadSession();
    return () => {
      window.removeEventListener("hashchange", handleHash);
      window.removeEventListener("susucircle:signed-out", handleSignedOut);
    };
  }, [loadSession, notify]);

  useEffect(() => {
    if (booting) return;
    if (user && ["welcome", "login", "register", "forgot"].includes(route.page)) go("dashboard");
    if (user && route.page === "platformAdmin" && !user.isPlatformAdmin) go("dashboard");
    if (
      !user &&
      !["welcome", "login", "register", "forgot", "resetPassword", "help", "privacyPolicy", "terms"].includes(route.page)
    ) go("login");
  }, [booting, route.page, user]);

  async function signIn(token: string, nextUser: User) {
    sessionStorage.setItem("susucircle-token", token);
    setUser(nextUser);
    if (route.page !== "paymentReturn") go("dashboard");
  }

  async function signOut() {
    const logoutRequest = api.logout();
    sessionStorage.removeItem("susucircle-token");
    setUser(null);
    go("login");
    try {
      await logoutRequest;
      notify("You have signed out.");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        notify("Your session has ended.");
        return;
      }
      notify(`You’re signed out on this device, but the server could not revoke your session: ${errorText(error)}`, "error");
    }
  }

  if (booting) return <LoadingScreen label="Getting your circles ready" />;
  if (bootError) {
    return <main className="standalone-message"><div className="message-card">
      <div className="brand-mark">s</div><h1>We couldn't connect</h1>
      <p>{bootError}</p><button className="button button-primary" onClick={() => void loadSession()}>Try again</button>
    </div></main>;
  }
  if (!user) {
    if (route.page === "welcome") return <WelcomePage />;
    if (route.page === "forgot") return <ForgotPasswordPage />;
    if (route.page === "resetPassword") return <ResetPasswordPage token={route.token ?? ""} />;
    if (route.page === "help") return <HelpPage isSignedIn={false} />;
    if (route.page === "privacyPolicy") return <LegalPage type="privacy" />;
    if (route.page === "terms") return <LegalPage type="terms" />;
    return <><AuthPage initialMode={route.page === "register" ? "register" : "login"} onSignedIn={signIn} notify={notify} />{notice && <Toast notice={notice} />}</>;
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <Sidebar user={user} route={route} onSignOut={() => void signOut()} />
      <main className="main-column" id="main-content" tabIndex={-1}>
        <Topbar user={user} />
        {route.page === "dashboard" && <DashboardPage user={user} notify={notify} />}
        {route.page === "circles" && <MyCirclesPage />}
        {route.page === "createCircle" && <CreateCirclePage notify={notify} />}
        {route.page === "joinCircle" && <JoinCirclePage notify={notify} />}
        {route.page === "circle" && route.id && <CirclePage key={route.id} circleId={route.id} currentUserId={user.id} notify={notify} />}
        {route.page === "addMembers" && route.id && <AddMembersPage key={route.id} circleId={route.id} />}
        {route.page === "transactions" && <TransactionsPage />}
        {route.page === "notifications" && <NotificationsPage />}
        {route.page === "platformAdmin" && user.isPlatformAdmin && <PlatformAdminPage notify={notify} />}
        {route.page === "settings" && <SettingsPage />}
        {route.page === "help" && <HelpPage isSignedIn />}
        {route.page === "privacyPolicy" && <LegalPage type="privacy" />}
        {route.page === "terms" && <LegalPage type="terms" />}
        {route.page === "paymentMethods" && <PaymentMethodsPage />}
        {route.page === "profile" && <ProfilePage user={user} onUpdated={setUser} onSignOut={() => void signOut()} notify={notify} />}
        {route.page === "resetPassword" && <ResetPasswordPage token={route.token ?? ""} />}
        {route.page === "paymentReturn" && <PaymentReturnPage reference={route.reference ?? ""} />}
        {route.page === "success" && <ResultPage type="success" circleId={route.id} />}
        {route.page === "error" && <ResultPage type="error" />}
      </main>
      {notice && <Toast notice={notice} />}
    </div>
  );
}

function Logo({ href = "#/dashboard", className = "brand" }: { href?: string; className?: string }) {
  return <a className={className} href={href} aria-label="SusuCircle home">
    <span className="brand-mark">s</span><span>Susu<span className="brand-light">Circle</span></span>
  </a>;
}

function Sidebar({ user, route, onSignOut }: { user: User; route: Route; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const isCircle = route.page === "circle" || route.page === "addMembers";
  const circleWorkspace = ["circles", "createCircle", "joinCircle", "circle", "addMembers"].includes(route.page);

  useEffect(() => {
    if (!open) return;
    sidebarRef.current?.querySelector<HTMLElement>("a[href], button:not(:disabled)")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function closeMenu() {
    if (!open) return;
    setOpen(false);
    menuButtonRef.current?.focus();
  }

  return <>
    <button ref={menuButtonRef} className="mobile-menu button-icon" aria-label={open ? "Close navigation" : "Open navigation"}
      aria-controls="primary-navigation" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? <X size={20} /> : <Menu size={20} />}
    </button>
    {open && <button className="mobile-scrim" aria-label="Close navigation" onClick={closeMenu} />}
    <aside ref={sidebarRef} id="primary-navigation" className={`sidebar${open ? " sidebar-open" : ""}`}>
      <div className="sidebar-brand"><Logo /></div>
      <div className="sidebar-label">WORKSPACE</div>
      <nav className="side-nav" aria-label="Main navigation">
        <a className={`nav-link${route.page === "dashboard" ? " active" : ""}`} href="#/dashboard" onClick={closeMenu}>
          <Home size={18} /> Overview
        </a>
        <a className={`nav-link${circleWorkspace ? " active" : ""}`} href="#/circles" onClick={closeMenu}>
          <Users size={18} /> My Circles
        </a>
        <a className={`nav-link${route.page === "transactions" ? " active" : ""}`} href="#/transactions" onClick={closeMenu}>
          <CreditCard size={18} /> Transactions
        </a>
        <a className={`nav-link${route.page === "notifications" ? " active" : ""}`} href="#/notifications" onClick={closeMenu}>
          <Bell size={18} /> Notifications
        </a>
        {user.isPlatformAdmin && <a className={`nav-link${route.page === "platformAdmin" ? " active" : ""}`} href="#/platform-admin" onClick={closeMenu}>
          <ShieldCheck size={18} /> Platform Admin
        </a>}
        <a className={`nav-link${route.page === "settings" ? " active" : ""}`} href="#/settings" onClick={closeMenu}>
          <Settings size={18} /> Settings
        </a>
        <a className={`nav-link${route.page === "help" ? " active" : ""}`} href="#/help" onClick={closeMenu}>
          <CircleHelp size={18} /> Help &amp; Support
        </a>
        {isCircle && <a className="nav-link active" href={window.location.hash} onClick={closeMenu}>
          <Users size={18} /> Circle details
        </a>}
      </nav>
      <div className="sidebar-bottom">
        <div className="help-note"><span className="help-icon"><CircleHelp size={17} /></span>
          <div><strong>Here to help</strong><p>Keep your group in sync, one round at a time.</p></div>
        </div>
        <a className={`profile-link${route.page === "profile" ? " profile-active" : ""}`} href="#/profile" onClick={closeMenu}>
          <Avatar name={user.name} imageUrl={user.avatarUrl} /><span className="profile-link-text"><strong>{user.name}</strong><small>Account settings</small></span>
          <Settings size={17} className="profile-settings" />
        </a>
        <button type="button" className="nav-link signout-link" onClick={onSignOut}><LogOut size={17} /> Sign out</button>
      </div>
    </aside>
  </>;
}

function Topbar({ user }: { user: User }) {
  const firstName = user.name.trim().split(/\s+/)[0] || user.name;
  const route = routeFromHash();
  const titles: Record<Route["page"], string> = {
    welcome: "Welcome",
    login: "Sign in",
    register: "Create account",
    forgot: "Reset password",
    dashboard: "Overview",
    circles: "My Circles",
    createCircle: "Create a circle",
    joinCircle: "Join a circle",
    circle: "Circle details",
    addMembers: "Add members",
    transactions: "Transactions",
    notifications: "Notifications",
    platformAdmin: "Platform Admin",
    settings: "Settings",
    help: "Help & Support",
    privacyPolicy: "Privacy Policy",
    terms: "Terms & Conditions",
    paymentMethods: "Payment methods",
    profile: "Account settings",
    success: "Success",
    error: "Something went wrong",
    resetPassword: "Choose a new password",
    paymentReturn: "Confirming your payment",
  };
  return <header className="topbar">
    <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>
      {titles[route.page]}
    </strong></div>
    <div className="topbar-user"><span>Welcome back, {firstName}</span><a className="avatar-button" href="#/profile" aria-label="Account settings"><Avatar name={user.name} imageUrl={user.avatarUrl} /></a></div>
  </header>;
}

function Avatar({ name, small = false, imageUrl }: { name: string; small?: boolean; imageUrl?: string | null }) {
  return <span className={`avatar${small ? " avatar-small" : ""}`} aria-hidden="true">
    {imageUrl ? <img src={imageUrl} alt="" /> : initials(name) || "?"}
  </span>;
}

function LoadingScreen({ label }: { label: string }) {
  return <main className="loading-screen" aria-live="polite"><div className="spinner" /><p>{label}…</p></main>;
}

function Toast({ notice }: { notice: Notice }) {
  return <div className={`toast toast-${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>
    {notice.kind === "success" ? <Check size={18} /> : <CircleHelp size={18} />}{notice.message}
  </div>;
}

interface CircleSnapshot {
  circle: Circle;
  members: Member[];
  contributions: Contribution[];
  payouts: Payout[];
}

async function loadCircleSnapshots(): Promise<CircleSnapshot[]> {
  const { circles } = await api.listCircles();
  return Promise.all(circles.map(async (circle) => {
    const [memberResult, contributionResult, payoutResult] = await Promise.all([
      api.listMembers(circle.id),
      api.listContributions(circle.id),
      api.listPayouts(circle.id),
    ]);
    return {
      circle,
      members: memberResult.members,
      contributions: contributionResult.contributions,
      payouts: payoutResult.payouts,
    };
  }));
}

function useCircleSnapshots() {
  const [snapshots, setSnapshots] = useState<CircleSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadId, setReloadId] = useState(0);
  const refresh = useCallback(() => setReloadId((current) => current + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    loadCircleSnapshots().then((result) => {
      if (active) setSnapshots(result);
    }).catch((cause: unknown) => {
      if (active) setError(errorText(cause));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [reloadId]);
  return { snapshots, loading, error, refresh };
}

interface DashboardActivity {
  id: string;
  kind: "contribution" | "payout";
  amount: number;
  circleName: string;
  memberName: string;
  paidAt: string;
}

function buildDashboardActivity(snapshots: CircleSnapshot[], userId: string): DashboardActivity[] {
  return snapshots.flatMap((snapshot) => {
    const memberById = new Map(snapshot.members.map((member) => [member.id, member]));
    const contributions = snapshot.contributions
      .filter((contribution) => contribution.status === "paid" && Boolean(contribution.paidAt))
      .map((contribution): DashboardActivity => ({
        id: `contribution-${contribution.id}`,
        kind: "contribution",
        amount: contribution.amount,
        circleName: snapshot.circle.name,
        memberName: memberById.get(contribution.membershipId)?.userId === userId
          ? "You" : memberById.get(contribution.membershipId)?.name ?? "A member",
        paidAt: contribution.paidAt!,
      }));
    const payouts = snapshot.payouts.map((payout): DashboardActivity => ({
      id: `payout-${payout.id}`,
      kind: "payout",
      amount: payout.amount,
      circleName: snapshot.circle.name,
      memberName: memberById.get(payout.membershipId)?.userId === userId
        ? "You" : memberById.get(payout.membershipId)?.name ?? "A member",
      paidAt: payout.paidAt,
    }));
    return [...contributions, ...payouts];
  }).sort((a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime());
}

interface UpcomingItem {
  id: string;
  kind: "Contribution" | "Payout";
  amount: number | null;
  circleName: string;
  round: number;
  date: Date | null;
  status: string;
}

type SavingsRange = "1M" | "3M" | "6M" | "1Y";

function currentRound(circle: Circle) {
  const allPayoutsRecorded = circle.memberCount > 0 && circle.payoutCount >= circle.memberCount;
  if ((circle.status === "completed" || circle.status === "archived") && allPayoutsRecorded) {
    return circle.memberCount;
  }
  return circle.currentRound ?? circle.payoutCount + 1;
}

function scheduledRoundDate(circle: Circle, round: number) {
  const persistedDate = circle.scheduledDueDates.find((item) => item.round === round)?.dueAt;
  return new Date(persistedDate ?? circle.startDate);
}

function shortDate(date: Date) {
  return new Intl.DateTimeFormat("en-GH", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Accra",
  }).format(date);
}

const accraCalendarDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Accra",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function accraDayStart(value: Date) {
  const parts = accraCalendarDate.formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((item) => item.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day"));
}

function scheduleStatus(date: Date) {
  const daysUntil = Math.round((accraDayStart(date) - accraDayStart(new Date())) / 86_400_000);
  if (daysUntil < 0) return "Scheduled date passed";
  if (daysUntil <= 7) return "Due soon";
  return "Upcoming";
}

function relativeDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (days < 0) return shortDate(date);
  if (days === 0) return "Today";
  if (days < 7) return `${days} ${days === 1 ? "day" : "days"} ago`;
  if (days < 14) return "1 week ago";
  return shortDate(date);
}

function buildSavingsBuckets(contributions: Contribution[], range: SavingsRange) {
  const now = new Date();
  const count = range === "1M" ? 5 : range === "3M" ? 3 : range === "6M" ? 6 : 12;
  const buckets = Array.from({ length: count }, (_, index) => {
    const date = range === "1M"
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30 + Math.round(index * 30 / (count - 1)), 12)
      : new Date(now.getFullYear(), now.getMonth() - (count - 1 - index), 1, 12);
    return {
      label: new Intl.DateTimeFormat("en-GH", { month: "short", day: range === "1M" ? "numeric" : undefined }).format(date),
      amount: 0,
      date,
    };
  });

  for (const contribution of contributions) {
    if (contribution.status !== "paid" || !contribution.paidAt) continue;
    const paidAt = new Date(contribution.paidAt);
    if (Number.isNaN(paidAt.getTime())) continue;
    let index = -1;
    if (range === "1M") {
      const daysAgo = (now.getTime() - paidAt.getTime()) / 86_400_000;
      if (daysAgo >= 0 && daysAgo <= 30) index = Math.min(count - 1, Math.floor((30 - daysAgo) / 6));
    } else {
      index = buckets.findIndex((bucket) =>
        bucket.date.getFullYear() === paidAt.getFullYear() && bucket.date.getMonth() === paidAt.getMonth());
    }
    if (index >= 0) buckets[index].amount += contribution.amount;
  }
  return buckets;
}

function DashboardPage({ user, notify }: {
  user: User;
  notify: (message: string, kind?: Notice["kind"]) => void;
}) {
  const { snapshots, loading, error, refresh } = useCircleSnapshots();
  const [dialog, setDialog] = useState<"create" | "join" | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<SavingsRange>("1M");
  const [showAllCircles, setShowAllCircles] = useState(false);
  const [showAllActivity, setShowAllActivity] = useState(false);

  async function createCircle(input: CircleInput) {
    setSaving(true);
    try {
      const { circle } = await api.createCircle(input);
      notify("Your circle is ready to go.");
      setDialog(null);
      go(`success/${encodeURIComponent(circle.id)}`);
    } catch (cause) {
      notify(errorText(cause), "error");
    } finally {
      setSaving(false);
      setDialog(null);
    }
  }
  async function joinCircle(code: string) {
    setSaving(true);
    try {
      const { circle } = await api.joinCircle(code);
      notify(`You've joined ${circle.name}.`);
      go(`success/${encodeURIComponent(circle.id)}`);
    } catch (cause) {
      notify(errorText(cause), "error");
      setSaving(false);
    }
  }

  const circles = snapshots.map((snapshot) => snapshot.circle);
  const filtered = circles.filter((circle) => circle.name.toLowerCase().includes(search.trim().toLowerCase()));
  const activeCount = circles.filter((circle) => circle.status === "active").length;
  const ownedMemberIds = new Set(snapshots.flatMap((snapshot) =>
    snapshot.members.filter((member) => member.userId === user.id).map((member) => member.id)));
  const personalContributions = snapshots.flatMap((snapshot) =>
    snapshot.contributions.filter((contribution) => ownedMemberIds.has(contribution.membershipId)));
  const paidContributions = personalContributions.filter((contribution) =>
    contribution.status === "paid" && Boolean(contribution.paidAt));
  const totalPaid = paidContributions.reduce((sum, contribution) => sum + contribution.amount, 0);
  const today = new Date();
  const thisMonthTotal = paidContributions.reduce((sum, contribution) => {
    const paidAt = new Date(contribution.paidAt!);
    return paidAt.getFullYear() === today.getFullYear() && paidAt.getMonth() === today.getMonth()
      ? sum + contribution.amount : sum;
  }, 0);
  const previousMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const previousMonthTotal = paidContributions.reduce((sum, contribution) => {
    const paidAt = new Date(contribution.paidAt!);
    return paidAt.getFullYear() === previousMonth.getFullYear() && paidAt.getMonth() === previousMonth.getMonth()
      ? sum + contribution.amount : sum;
  }, 0);

  const upcoming = snapshots.flatMap((snapshot): UpcomingItem[] => {
    const { circle, members, contributions, payouts } = snapshot;
    if (circle.status !== "active") return [];
    const member = members.find((item) => item.userId === user.id);
    if (!member) return [];
    const round = currentRound(circle);
    const ownContribution = contributions.find((item) => item.round === round && item.membershipId === member.id);
    const roundPayments = contributions.filter((item) => item.round === round && item.status === "paid");
    const payoutRecorded = payouts.some((payout) => payout.round === round);
    const items: UpcomingItem[] = [];
    if (ownContribution?.status !== "paid") {
      const date = scheduledRoundDate(circle, round);
      items.push({
        id: `${circle.id}-contribution-${round}`,
        kind: "Contribution",
        amount: circle.amount,
        circleName: circle.name,
        round,
        date,
        status: scheduleStatus(date),
      });
    }
    if (circle.nextRecipient?.id === member.id && !payoutRecorded) {
      const allContributed = members.length > 0 && roundPayments.length >= members.length;
      items.push({
        id: `${circle.id}-payout-${round}`,
        kind: "Payout",
        amount: allContributed ? roundPayments.reduce((sum, contribution) => sum + contribution.amount, 0) : null,
        circleName: circle.name,
        round,
        date: null,
        status: allContributed ? "Ready to record" : "After round contributions",
      });
    }
    return items;
  }).sort((a, b) => {
    if (!a.date) return b.date ? 1 : 0;
    if (!b.date) return -1;
    return a.date.getTime() - b.date.getTime();
  });
  const nextContribution = upcoming.filter((item) => item.kind === "Contribution");
  const nextContributionDate = nextContribution[0]?.date;
  const nextContributionAmount = nextContributionDate
    ? nextContribution.filter((item) => item.date?.getTime() === nextContributionDate.getTime())
      .reduce((sum, item) => sum + (item.amount ?? 0), 0)
    : 0;
  const nextPayout = snapshots
    .filter(({ circle }) => circle.status === "active" && circle.nextRecipient)
    .sort((a, b) => scheduledRoundDate(a.circle, currentRound(a.circle)).getTime()
      - scheduledRoundDate(b.circle, currentRound(b.circle)).getTime())[0];

  const activity = buildDashboardActivity(snapshots, user.id);
  const chartContributions = paidContributions.filter((contribution) => Boolean(contribution.paidAt));
  const monthChange = previousMonthTotal > 0
    ? Math.round(((thisMonthTotal - previousMonthTotal) / previousMonthTotal) * 100)
    : null;
  const greeting = today.getHours() < 12 ? "Good morning" : today.getHours() < 18 ? "Good afternoon" : "Good evening";

  return <section className="page-content dashboard-page">
    <div className="dashboard-hero">
      <div className="dashboard-hero-copy">
        <p className="dashboard-hero-kicker">YOUR SAVINGS, TOGETHER</p>
        <h1>{greeting}, {user.name.trim().split(/\s+/)[0] || user.name}!</h1>
        <p>Here’s what’s happening with your savings today.</p>
        <div className="dashboard-hero-actions">
          <button className="button hero-button-light" onClick={() => go("circles/join")}><ArrowDownLeft size={17} /> Join a circle</button>
          <button className="button hero-button-outline" onClick={() => go("circles/new")}><Plus size={17} /> Create a circle</button>
        </div>
      </div>
      <div className="dashboard-hero-art" aria-hidden="true">
        <span className="hero-art-orbit hero-art-orbit-one" />
        <span className="hero-art-orbit hero-art-orbit-two" />
        <PiggyBank className="hero-piggy" size={88} strokeWidth={1.4} />
        <Coins className="hero-coins" size={34} strokeWidth={1.6} />
        <TrendingUp className="hero-trend" size={55} strokeWidth={1.6} />
      </div>
    </div>

    {loading && snapshots.length === 0 ? <div className="dashboard-loading" aria-label="Loading dashboard">
      <div className="dashboard-kpis">{Array.from({ length: 4 }, (_, index) => <div className="dashboard-skeleton" key={index} />)}</div>
      <div className="dashboard-panels-skeleton"><div className="dashboard-skeleton" /><div className="dashboard-skeleton" /></div>
    </div> : error ? <ErrorPanel message={error} onRetry={() => void refresh()} /> : <>
      <div className="dashboard-kpis">
        <DashboardMetric icon={<Coins size={23} />} label="Total Contributions" value={money(totalPaid)}
          detail={monthChange === null
            ? thisMonthTotal > 0 ? "Contributions started this month" : "No recorded contributions yet"
            : `${monthChange >= 0 ? "+" : ""}${monthChange}% vs last month`}
          trend={monthChange === null ? null : monthChange >= 0 ? "up" : "down"} tint="green" />
        <DashboardMetric icon={<Users size={23} />} label="Active Circles" value={String(activeCount)}
          detail={circles.length > 0 ? `${circles.length} circle${circles.length === 1 ? "" : "s"} in your account` : "Join or create your first circle"}
          tint="green" />
        <DashboardMetric icon={<CalendarDays size={23} />} label="Next Contribution"
          value={nextContribution.length > 0 ? money(nextContributionAmount) : "—"}
          detail={nextContributionDate ? shortDate(nextContributionDate) : "No pending contributions"}
          tint="green" />
        <DashboardMetric icon={<Trophy size={23} />} label="Next Payout"
          value={nextPayout ? `Round ${currentRound(nextPayout.circle)}` : "—"}
          detail={nextPayout?.circle.name ?? "No upcoming circle payout"}
          tint="gold" />
      </div>

      <DashboardNotificationSummary />

      <div className="dashboard-panels">
        <section className="dashboard-panel dashboard-circles-panel" id="circles-panel">
          <div className="dashboard-panel-heading">
            <div className="dashboard-panel-title"><Users size={20} /><div><h2>Your Savings Circles</h2><p>Progress and upcoming turns for your groups.</p></div></div>
            <div className="dashboard-panel-tools">
              <label className="search-field"><span className="sr-only">Search circles</span>
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a circle" /></label>
              {filtered.length > 3 && <button className="dashboard-text-button" onClick={() => setShowAllCircles(!showAllCircles)}>
                {showAllCircles ? "Show less" : "View all"} <ArrowRight size={15} />
              </button>}
            </div>
          </div>
          {filtered.length === 0
            ? <EmptyCircles hasCircles={circles.length > 0} onCreate={() => setDialog("create")} onJoin={() => setDialog("join")} />
            : <div className="dashboard-circle-list">
              {snapshots.filter((snapshot) => filtered.some((circle) => circle.id === snapshot.circle.id))
                .slice(0, showAllCircles ? undefined : 3)
                .map((snapshot) => <DashboardCircleCard key={snapshot.circle.id} snapshot={snapshot} />)}
            </div>}
          <div className="dashboard-privacy-note"><ShieldCheck size={16} />
            <span>Contribution checkout is hosted by Paystack when enabled; payouts are coordinated by circle members.</span>
          </div>
        </section>

        <SavingsOverview contributions={chartContributions} range={range} onRangeChange={setRange} />

        <UpcomingPayments items={upcoming} />

        <RecentActivity activity={activity} showAll={showAllActivity} onToggle={() => setShowAllActivity(!showAllActivity)} />
      </div>
    </>}

    {dialog === "create" && <CircleDialog title="Start a new circle" description="Set up the details. You can invite members once it’s created."
      onClose={() => setDialog(null)}><CircleForm saving={saving} submitLabel="Create circle" onSubmit={(input) => void createCircle(input)} /></CircleDialog>}
    {dialog === "join" && <CircleDialog title="Join a circle" description="Enter the invite code your circle admin shared with you."
      onClose={() => setDialog(null)}><JoinForm saving={saving} onSubmit={(code) => void joinCircle(code)} /></CircleDialog>}
  </section>;
}

function MyCirclesPage() {
  const { snapshots, loading, error, refresh } = useCircleSnapshots();
  const [search, setSearch] = useState("");
  const filtered = snapshots.filter(({ circle }) => circle.name.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="page-content screen-page">
    <div className="page-heading heading-with-actions">
      <div><p className="eyebrow">YOUR SAVINGS GROUPS</p><h1>My Circles</h1>
        <p className="page-subtitle">Manage the groups you’re saving with.</p></div>
      <div className="heading-actions"><a className="button button-outline" href="#/circles/join"><ArrowDownLeft size={17} /> Join a circle</a>
        <a className="button button-primary" href="#/circles/new"><Plus size={18} /> Create a circle</a></div>
    </div>
    <div className="screen-toolbar">
      <p>{snapshots.length} {snapshots.length === 1 ? "circle" : "circles"}</p>
      <label className="screen-search"><Search size={16} /><span className="sr-only">Search circles</span>
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search circles" /></label>
    </div>
    {loading && snapshots.length === 0 ? <div className="skeleton-grid" aria-label="Loading circles"><div /><div /><div /></div>
      : error ? <ErrorPanel message={error} onRetry={refresh} />
        : filtered.length === 0 ? <EmptyCircles hasCircles={snapshots.length > 0}
          onCreate={() => go("circles/new")} onJoin={() => go("circles/join")} />
          : <div className="my-circle-list">{filtered.map(({ circle }) =>
            <a className="my-circle-card" href={`#/circle/${encodeURIComponent(circle.id)}`} key={circle.id}>
              <span className="my-circle-photo"><img src="/images/circle-gathering.jpg" alt="" />
                <span className={`status-pill status-${circle.status}`}>{circle.status}</span></span>
              <span className="my-circle-copy"><strong>{circle.name}</strong>
                <small>{circle.memberCount} {circle.memberCount === 1 ? "member" : "members"} · {money(circle.amount)} · {frequencyLabel(circle.frequency)}</small>
                <span className="my-circle-progress">Round {currentRound(circle)} of {circle.memberCount} <i><b style={{
                  width: `${circle.memberCount ? Math.min(100, (circle.payoutCount / circle.memberCount) * 100) : 0}%`,
                }} /></i></span>
              </span><ArrowRight className="my-circle-arrow" size={18} />
            </a>)}</div>}
    <p className="screen-disclaimer"><ShieldCheck size={16} /> Contribution checkout may use Paystack; payouts are still arranged manually by circle members.</p>
  </section>;
}

function CreateCirclePage({ notify }: { notify: (message: string, kind?: Notice["kind"]) => void }) {
  const [saving, setSaving] = useState(false);
  async function create(input: CircleInput) {
    setSaving(true);
    try {
      const { circle } = await api.createCircle(input);
      notify("Your circle is ready to go.");
      go(`success/${encodeURIComponent(circle.id)}`);
    } catch (cause) {
      notify(errorText(cause), "error");
    } finally {
      setSaving(false);
    }
  }
  return <section className="page-content screen-page">
    <a className="back-link" href="#/circles"><ArrowLeft size={16} /> My Circles</a>
    <div className="page-heading"><p className="eyebrow">START SAVING TOGETHER</p><h1>Create a Circle</h1>
      <p className="page-subtitle">Set the contribution amount and schedule for your group.</p></div>
    <div className="create-circle-layout">
      <article className="create-circle-photo"><img src="/images/circle-gathering.jpg" alt="Friends meeting together around a table" />
        <div><Users size={20} /><strong>Make every turn count.</strong><p>Invite the people you trust after your circle is created.</p></div>
      </article>
      <div className="panel create-circle-form"><CircleForm saving={saving} submitLabel="Create circle" onCancel={() => go("circles")} onSubmit={(input) => void create(input)} /></div>
    </div>
  </section>;
}

function JoinCirclePage({ notify }: { notify: (message: string, kind?: Notice["kind"]) => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function join(code: string) {
    setSaving(true);
    setError("");
    try {
      const { circle } = await api.joinCircle(code);
      notify(`You’ve joined ${circle.name}.`);
      go(`success/${encodeURIComponent(circle.id)}`);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }
  return <section className="page-content screen-page">
    <a className="back-link" href="#/circles"><ArrowLeft size={16} /> My Circles</a>
    <div className="join-circle-layout">
      <div className="join-circle-photo"><img src="/images/community-savings.jpg" alt="Friends supporting one another as a group" />
        <div><p className="eyebrow">BETTER TOGETHER</p><h1>Join a Circle</h1><p>Enter the invite code your circle admin shared with you.</p></div>
      </div>
      <section className="panel join-circle-form">
        <span className="form-icon"><Users size={23} /></span><h2>Join a circle</h2>
        <p className="panel-empty">Ask the circle admin for the invite code, then enter it below.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <JoinForm saving={saving} onCancel={() => go("circles")} onSubmit={(code) => void join(code)} />
      </section>
    </div>
  </section>;
}

function AddMembersPage({ circleId }: { circleId: string }) {
  const [circle, setCircle] = useState<Circle | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([api.getCircle(circleId), api.listMembers(circleId)])
      .then(([circleResult, memberResult]) => {
        if (!active) return;
        setCircle(circleResult.circle);
        setMembers(memberResult.members);
      })
      .catch((cause: unknown) => { if (active) setError(errorText(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [circleId]);

  if (loading) return <section className="page-content"><LoadingScreen label="Loading invite details" /></section>;
  if (error || !circle) return <section className="page-content"><ErrorPanel message={error || "This circle could not be found."} onRetry={() => window.location.reload()} /></section>;
  return <section className="page-content screen-page">
    <a className="back-link" href={`#/circle/${encodeURIComponent(circleId)}`}><ArrowLeft size={16} /> Circle details</a>
    <div className="page-heading"><p className="eyebrow">GROW YOUR GROUP</p><h1>Add Members</h1>
      <p className="page-subtitle">Invite people to join {circle.name}.</p></div>
    <div className="add-members-layout">
      <article className="panel add-members-panel">
        <div className="panel-heading"><div><h2>Invite people to this circle</h2>
          <p>Members join with the invite code. They create their own account and join the circle.</p></div></div>
        {circle.status !== "active" ? <p className="form-hint">This circle is no longer accepting new members.</p>
          : circle.role === "admin" ? <InviteCode code={circle.inviteCode ?? ""} />
            : <p className="form-hint">Only the circle admin can share an invite code. Ask them to invite new members.</p>}
      </article>
      <article className="panel add-members-panel">
        <div className="panel-heading"><div><h2>Current members</h2><p>{members.length} {members.length === 1 ? "person" : "people"} in this circle.</p></div></div>
        <div className="members-list">{members.map((member) => <div className="member-row" key={member.id}>
          <span className="member-position">#{member.payoutPosition}</span><Avatar name={member.name} />
          <span className="payout-person"><strong>{member.name}</strong><small>{member.isAdmin ? "Circle admin" : `Payout position ${member.payoutPosition}`}</small></span>
        </div>)}</div>
      </article>
    </div>
    <p className="screen-disclaimer"><ShieldCheck size={16} /> Members join the circle themselves; the app does not import contacts or add people without their consent.</p>
  </section>;
}

interface TransactionRow {
  id: string;
  kind: "Contribution" | "Payout";
  circleId: string;
  circleName: string;
  memberName: string;
  round: number;
  amount: number;
  status: string;
  paidAt: string | null;
}

function TransactionsPage() {
  const { snapshots, loading, error, refresh } = useCircleSnapshots();
  const [filter, setFilter] = useState<"all" | "contributions" | "payouts">("all");
  const transactions: TransactionRow[] = snapshots.flatMap((snapshot) => {
    const memberById = new Map(snapshot.members.map((member) => [member.id, member.name]));
    const contributions = snapshot.contributions.map((item): TransactionRow => ({
      id: `c-${item.id}`, kind: "Contribution", circleId: snapshot.circle.id, circleName: snapshot.circle.name,
      memberName: memberById.get(item.membershipId) ?? "Circle member", round: item.round,
      amount: item.amount, status: item.status, paidAt: item.paidAt,
    }));
    const payouts = snapshot.payouts.map((item): TransactionRow => ({
      id: `p-${item.id}`, kind: "Payout", circleId: snapshot.circle.id, circleName: snapshot.circle.name,
      memberName: memberById.get(item.membershipId) ?? "Circle member", round: item.round,
      amount: item.amount, status: "paid", paidAt: item.paidAt,
    }));
    return [...contributions, ...payouts];
  }).sort((a, b) => new Date(b.paidAt ?? 0).getTime() - new Date(a.paidAt ?? 0).getTime());
  const visible = transactions.filter((item) => filter === "all" ||
    (filter === "contributions" ? item.kind === "Contribution" : item.kind === "Payout"));

  return <section className="page-content screen-page">
    <div className="page-heading"><p className="eyebrow">SHARED RECORD</p><h1>Transactions</h1>
      <p className="page-subtitle">Contributions and payouts recorded in your circles.</p></div>
    <section className="panel transactions-panel">
      <div className="transaction-filters" role="group" aria-label="Filter transactions">
        {(["all", "contributions", "payouts"] as const).map((item) => <button key={item}
          className={filter === item ? "filter-active" : ""} aria-pressed={filter === item}
          onClick={() => setFilter(item)}>{item[0].toUpperCase() + item.slice(1)}</button>)}
      </div>
      {loading && snapshots.length === 0 ? <div className="skeleton-grid" aria-label="Loading transactions"><div /><div /></div>
        : error ? <ErrorPanel message={error} onRetry={refresh} />
          : visible.length === 0 ? <div className="empty-inline"><div className="empty-illustration"><CreditCard size={24} /></div>
            <h3>No transactions yet</h3><p>Recorded contributions and payouts will appear here.</p></div>
            : <div className="transaction-list">{visible.map((item) =>
              <article className="transaction-row" key={item.id}>
                <span className={`transaction-kind-icon transaction-${item.kind.toLowerCase()}`}>
                  {item.kind === "Contribution" ? <ArrowDownLeft size={18} /> : <HandCoins size={18} />}
                </span>
                <div className="transaction-copy"><strong>{item.kind}</strong>
                  <span>{item.memberName} · <a href={`#/circle/${encodeURIComponent(item.circleId)}`}>{item.circleName}</a></span>
                  <small>Round {item.round} · {item.paidAt ? prettyDate(item.paidAt) : "Date not recorded"}</small></div>
                <div className="transaction-value"><strong>{item.kind === "Contribution" && item.status !== "paid" ? "—" : "+"}{money(item.amount)}</strong>
                  <span className={`status-badge status-${item.status}`}>{item.status}</span></div>
              </article>)}</div>}
    </section>
  </section>;
}

function NotificationsPage() {
  const [notifications, setNotifications] = useState<InboxNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [emailConfigured, setEmailConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadId, setReloadId] = useState(0);
  const refresh = () => setReloadId((current) => current + 1);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api.getNotifications().then((result) => {
      if (!active) return;
      setNotifications(result.notifications);
      setUnreadCount(result.unreadCount);
      setEmailConfigured(result.emailConfigured);
    }).catch((cause: unknown) => {
      if (active) setError(errorText(cause));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [reloadId]);

  async function markRead(id: string) {
    try {
      await api.markNotificationRead(id);
      const readAt = new Date().toISOString();
      setNotifications((items) => items.map((item) => item.id === id ? { ...item, readAt } : item));
      setUnreadCount((count) => Math.max(0, count - 1));
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  async function markAllRead() {
    try {
      await api.markAllNotificationsRead();
      const readAt = new Date().toISOString();
      setNotifications((items) => items.map((item) => ({ ...item, readAt })));
      setUnreadCount(0);
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  return <section className="page-content screen-page">
    <div className="page-heading"><p className="eyebrow">YOUR CIRCLE UPDATES</p><h1>Notifications</h1>
      <p className="page-subtitle">Persistent updates from your circles and contribution schedule.</p></div>
    <section className="panel notifications-panel">
      <div className="panel-heading"><div><h2>Inbox <span className="inbox-count">{unreadCount} unread</span></h2>
        <p>Your latest 100 circle notifications.</p></div>
        <button className="text-button" type="button" onClick={() => void markAllRead()} disabled={!unreadCount}>Mark all read</button></div>
      {!emailConfigured && <p className="integration-notice" role="status">Email alerts are not configured. In-app notifications are still available.</p>}
      {error && <ErrorPanel message={error} onRetry={refresh} />}
      {loading && !notifications.length ? <div className="skeleton-grid" aria-label="Loading notifications"><div /><div /></div>
        : notifications.length ? <div className="inbox-list">{notifications.map((item) =>
          <article className={`inbox-item${item.readAt ? "" : " inbox-item-unread"}`} key={item.id}>
            <span className={`activity-kind-icon activity-kind-${item.type}`}>
              {item.type === "contribution_paid" ? <ArrowUpRight size={17} />
                : item.type === "payout_recorded" ? <Trophy size={17} /> : <CalendarDays size={17} />}
            </span>
            <div className="inbox-copy"><a href={`#/circle/${encodeURIComponent(item.circleId)}`} onClick={() => {
              if (!item.readAt) void markRead(item.id);
            }}><strong>{item.title}</strong><span>{item.message}</span></a>
              <time dateTime={item.createdAt}>{relativeDate(item.createdAt)}</time></div>
            {!item.readAt && <button className="mini-action mini-action-paid" type="button" onClick={() => void markRead(item.id)}>Mark read</button>}
          </article>)}</div>
          : !loading && !error ? <div className="dashboard-empty-inline"><Bell size={22} /><p>No notifications yet. Circle activity and due-date reminders will appear here.</p></div> : null}
    </section>
  </section>;
}

function PlatformAdminPage({ notify }: { notify: (message: string, kind?: Notice["kind"]) => void }) {
  const [section, setSection] = useState<PlatformSection>("overview");
  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [circles, setCircles] = useState<PlatformCircle[]>([]);
  const [payments, setPayments] = useState<Awaited<ReturnType<typeof api.listPlatformPayments>>["payments"]>([]);
  const [auditRecords, setAuditRecords] = useState<Awaited<ReturnType<typeof api.listPlatformAudit>>["records"]>([]);
  const [userTotal, setUserTotal] = useState(0);
  const [circleTotal, setCircleTotal] = useState(0);
  const [paymentTotal, setPaymentTotal] = useState(0);
  const [auditTotal, setAuditTotal] = useState(0);
  const [userPage, setUserPage] = useState(1);
  const [circlePage, setCirclePage] = useState(1);
  const [paymentPage, setPaymentPage] = useState(1);
  const [auditPage, setAuditPage] = useState(1);
  const [userReportPage, setUserReportPage] = useState(1);
  const [userSearch, setUserSearch] = useState("");
  const [circleSearch, setCircleSearch] = useState("");
  const [paymentSearch, setPaymentSearch] = useState("");
  const [reportSearch, setReportSearch] = useState("");
  const [userQuery, setUserQuery] = useState("");
  const [circleQuery, setCircleQuery] = useState("");
  const [paymentQuery, setPaymentQuery] = useState("");
  const [reportQuery, setReportQuery] = useState("");
  const [reportFromInput, setReportFromInput] = useState(() => reportDateInput(29));
  const [reportToInput, setReportToInput] = useState(() => reportDateInput());
  const [reportFrom, setReportFrom] = useState(() => reportDateInput(29));
  const [reportTo, setReportTo] = useState(() => reportDateInput());
  const [reportStatusInput, setReportStatusInput] = useState<"" | "active" | "suspended">("");
  const [reportStatus, setReportStatus] = useState<"" | "active" | "suspended">("");
  const [userStatus, setUserStatus] = useState<"" | "active" | "suspended">("");
  const [circleStatus, setCircleStatus] = useState<"" | "active" | "completed" | "archived">("");
  const [paymentStatus, setPaymentStatus] = useState<"" | "initializing" | "pending" | "succeeded" | "failed">("");
  const [overviewError, setOverviewError] = useState("");
  const [usersError, setUsersError] = useState("");
  const [circlesError, setCirclesError] = useState("");
  const [paymentsError, setPaymentsError] = useState("");
  const [auditError, setAuditError] = useState("");
  const [userReport, setUserReport] = useState<PlatformUserReport | null>(null);
  const [userReportError, setUserReportError] = useState("");
  const [userReportLoading, setUserReportLoading] = useState(false);
  const [userReportExporting, setUserReportExporting] = useState(false);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [usersLoading, setUsersLoading] = useState(true);
  const [circlesLoading, setCirclesLoading] = useState(true);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [savingId, setSavingId] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedUser, setSelectedUser] = useState<Awaited<ReturnType<typeof api.getPlatformUser>> | null>(null);
  const [userDetailLoading, setUserDetailLoading] = useState(false);
  const [userDetailError, setUserDetailError] = useState("");
  const [selectedCircleId, setSelectedCircleId] = useState("");
  const [selectedCircle, setSelectedCircle] = useState<Awaited<ReturnType<typeof api.getPlatformCircle>> | null>(null);
  const [circleDetailLoading, setCircleDetailLoading] = useState(false);
  const [circleDetailError, setCircleDetailError] = useState("");
  const [pendingAction, setPendingAction] = useState<PlatformAdminAction | null>(null);
  const [actionReason, setActionReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [reloadId, setReloadId] = useState(0);

  useEffect(() => {
    let active = true;
    setOverviewLoading(true);
    setOverviewError("");
    api.getPlatformOverview().then((result) => {
      if (active) setOverview(result);
    }).catch((cause: unknown) => {
      if (active) setOverviewError(errorText(cause));
    }).finally(() => {
      if (active) setOverviewLoading(false);
    });
    return () => { active = false; };
  }, [reloadId]);

  useEffect(() => {
    if (section !== "users") return;
    let active = true;
    setUsersLoading(true);
    setUsersError("");
    api.listPlatformUsers(userQuery, userPage, userStatus || undefined).then((result) => {
      if (!active) return;
      setUsers(result.users);
      setUserTotal(result.total);
    }).catch((cause: unknown) => {
      if (active) setUsersError(errorText(cause));
    }).finally(() => {
      if (active) setUsersLoading(false);
    });
    return () => { active = false; };
  }, [section, userQuery, userPage, userStatus, reloadId]);

  useEffect(() => {
    if (section !== "circles") return;
    let active = true;
    setCirclesLoading(true);
    setCirclesError("");
    api.listPlatformCircles(circleQuery, circlePage, circleStatus || undefined).then((result) => {
      if (!active) return;
      setCircles(result.circles);
      setCircleTotal(result.total);
    }).catch((cause: unknown) => {
      if (active) setCirclesError(errorText(cause));
    }).finally(() => {
      if (active) setCirclesLoading(false);
    });
    return () => { active = false; };
  }, [section, circleQuery, circlePage, circleStatus, reloadId]);

  useEffect(() => {
    if (section !== "userReport") return;
    let active = true;
    setUserReportLoading(true);
    setUserReportError("");
    api.getPlatformUserReport({
      q: reportQuery,
      status: reportStatus || undefined,
      from: reportFrom || undefined,
      to: reportTo || undefined,
      page: userReportPage,
    }).then((result) => {
      if (active) setUserReport(result);
    }).catch((cause: unknown) => {
      if (active) setUserReportError(errorText(cause));
    }).finally(() => {
      if (active) setUserReportLoading(false);
    });
    return () => { active = false; };
  }, [section, reportQuery, reportStatus, reportFrom, reportTo, userReportPage, reloadId]);

  useEffect(() => {
    if (section !== "payments") return;
    let active = true;
    setPaymentsLoading(true);
    setPaymentsError("");
    api.listPlatformPayments(paymentQuery, paymentPage, paymentStatus || undefined).then((result) => {
      if (!active) return;
      setPayments(result.payments);
      setPaymentTotal(result.total);
    }).catch((cause: unknown) => {
      if (active) setPaymentsError(errorText(cause));
    }).finally(() => {
      if (active) setPaymentsLoading(false);
    });
    return () => { active = false; };
  }, [section, paymentQuery, paymentPage, paymentStatus, reloadId]);

  useEffect(() => {
    if (section !== "audit") return;
    let active = true;
    setAuditLoading(true);
    setAuditError("");
    api.listPlatformAudit(auditPage).then((result) => {
      if (!active) return;
      setAuditRecords(result.records);
      setAuditTotal(result.total);
    }).catch((cause: unknown) => {
      if (active) setAuditError(errorText(cause));
    }).finally(() => {
      if (active) setAuditLoading(false);
    });
    return () => { active = false; };
  }, [section, auditPage, reloadId]);

  useEffect(() => {
    if (!selectedUserId) return;
    let active = true;
    setUserDetailLoading(true);
    setUserDetailError("");
    api.getPlatformUser(selectedUserId).then((result) => {
      if (active) setSelectedUser(result);
    }).catch((cause: unknown) => {
      if (active) setUserDetailError(errorText(cause));
    }).finally(() => {
      if (active) setUserDetailLoading(false);
    });
    return () => { active = false; };
  }, [selectedUserId, reloadId]);

  useEffect(() => {
    if (!selectedCircleId) return;
    let active = true;
    setCircleDetailLoading(true);
    setCircleDetailError("");
    api.getPlatformCircle(selectedCircleId).then((result) => {
      if (active) setSelectedCircle(result);
    }).catch((cause: unknown) => {
      if (active) setCircleDetailError(errorText(cause));
    }).finally(() => {
      if (active) setCircleDetailLoading(false);
    });
    return () => { active = false; };
  }, [selectedCircleId, reloadId]);

  async function submitAction(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingAction || actionReason.trim().length < 5) return;
    const targetId = pendingAction.kind === "user" ? pendingAction.user.id : pendingAction.circle.id;
    setSavingId(targetId);
    setActionError("");
    try {
      if (pendingAction.kind === "user") {
        await api.setPlatformUserStatus(pendingAction.user.id, pendingAction.status, actionReason.trim());
        notify(pendingAction.status === "suspended" ? "User suspended and session access revoked." : "User reactivated.");
      } else {
        await api.setPlatformCircleStatus(pendingAction.circle.id, pendingAction.status, actionReason.trim());
        notify(pendingAction.status === "archived" ? "Circle archived." : "Circle restored.");
      }
      setPendingAction(null);
      setActionReason("");
      setReloadId((current) => current + 1);
    } catch (cause: unknown) {
      setActionError(errorText(cause));
    } finally {
      setSavingId("");
    }
  }

  async function downloadUserReport() {
    if (Boolean(reportFromInput) !== Boolean(reportToInput)) {
      notify("Choose both dates, or clear both dates for an all-time report.", "error");
      return;
    }
    if (reportFromInput && reportToInput && reportFromInput > reportToInput) {
      notify("The end date must be on or after the start date.", "error");
      return;
    }
    setUserReportExporting(true);
    const filters = {
      q: reportSearch.trim(),
      status: reportStatusInput || undefined,
      from: reportFromInput || undefined,
      to: reportToInput || undefined,
    };
    setReportQuery(filters.q ?? "");
    setReportStatus(filters.status ?? "");
    setReportFrom(filters.from ?? "");
    setReportTo(filters.to ?? "");
    setUserReportPage(1);
    try {
      await api.downloadPlatformUserReport(filters);
      notify("Full filtered user report downloaded.");
    } catch (cause: unknown) {
      notify(errorText(cause), "error");
    } finally {
      setUserReportExporting(false);
    }
  }

  const metrics = overview?.metrics;
  const sections: { id: PlatformSection; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "users", label: "Users" },
    { id: "userReport", label: "User reports" },
    { id: "circles", label: "Circles" },
    { id: "payments", label: "Payments" },
    { id: "audit", label: "Admin activity" },
  ];
  function openAction(action: PlatformAdminAction) {
    setActionReason("");
    setActionError("");
    setPendingAction(action);
  }

  return <section className="page-content screen-page platform-admin-page">
    <div className="page-heading"><p className="eyebrow">RESTRICTED WORKSPACE</p><h1>Platform Admin</h1>
      <p className="page-subtitle">Operate SusuCircle’s user, circle, and payment workflows from one secure workspace.</p></div>
    <section className="platform-admin-notice"><ShieldCheck size={18} />
      <p>Restricted to server-authorized administrators. Sensitive actions require a reason and are recorded in the admin activity log.</p>
    </section>

    <nav className="platform-admin-nav" aria-label="Platform administration sections">
      {sections.map((item) => <button key={item.id} type="button" aria-current={section === item.id ? "page" : undefined}
        className={section === item.id ? "platform-admin-nav-active" : ""}
        onClick={() => setSection(item.id)}>{item.label}</button>)}
      <button className="platform-refresh" type="button" onClick={() => setReloadId((current) => current + 1)}><Activity size={15} /> Refresh data</button>
    </nav>

    {section === "overview" && <>
      <section className="platform-metrics" aria-label="Platform metrics">
        {overviewError ? <div className="platform-section-error"><ErrorPanel message={overviewError}
          onRetry={() => setReloadId((current) => current + 1)} /></div>
          : overviewLoading && !metrics ? <div className="platform-section-loading">Loading platform activity…</div>
            : metrics && <>
              <DashboardMetric icon={<Users size={22} />} label="Users" value={String(metrics.users)}
                detail={`${metrics.suspendedUsers} suspended`} tint="green" />
              <DashboardMetric icon={<Users size={22} />} label="Circles" value={String(metrics.circles)}
                detail={`${metrics.activeCircles} active · ${metrics.completedCircles} completed · ${metrics.archivedCircles} archived`} tint="green" />
              <DashboardMetric icon={<Coins size={22} />} label="Paid contributions" value={money(metrics.contributionAmount)}
                detail={`${metrics.paidContributions} of ${metrics.contributions} records`} tint="green" />
              <DashboardMetric icon={<HandCoins size={22} />} label="Recorded payouts" value={money(metrics.payoutAmount)}
                detail={`${metrics.payouts} payout${metrics.payouts === 1 ? "" : "s"} recorded`} tint="gold" />
              <DashboardMetric icon={<CreditCard size={22} />} label="Payments" value={String(metrics.payments)}
                detail={`${metrics.failedPayments} failed · ${metrics.pendingPayments} pending`} tint="gold" />
            </>}
      </section>
      <div className="platform-overview-grid">
        <section className="panel platform-admin-section">
          <div className="panel-heading"><div><h2>Recent circle activity</h2><p>Recorded contributions and payouts across SusuCircle.</p></div></div>
          {overviewError ? null : overviewLoading && !overview ? <div className="platform-section-loading">Loading activity…</div>
            : overview?.recentActivity.length ? <div className="platform-activity-list">{overview.recentActivity.map((item) =>
              <article className="platform-activity-row" key={item.id}>
                <span className={`activity-kind-icon activity-kind-${item.kind === "payout" ? "payout_recorded" : "contribution_paid"}`}>
                  {item.kind === "payout" ? <Trophy size={17} /> : <Activity size={17} />}
                </span>
                <p><strong>{item.memberName}</strong> {item.kind === "payout" ? "received a recorded payout" : `recorded a ${item.status} contribution`}
                  {" "}in <strong>{item.circleName}</strong>, round {item.round}.</p>
                <span className="platform-activity-amount">{money(item.amount)}</span>
                <time dateTime={item.createdAt}>{prettyDate(item.createdAt)}</time>
              </article>)}</div>
              : <div className="empty-inline"><h3>No activity yet</h3><p>Recorded contributions and payouts will appear here.</p></div>}
        </section>
        <section className="panel platform-admin-section">
          <div className="panel-heading"><div><h2>Payment health</h2><p>Read-only view of hosted contribution payments. Payouts remain manually recorded by circle admins.</p></div></div>
          {metrics ? <div className="platform-payment-health">
            <div><span className="status-pill status-succeeded">Succeeded</span><strong>{metrics.succeededPayments}</strong><small>{money(metrics.succeededPaymentAmount)} processed</small></div>
            <div><span className="status-pill status-pending">Pending</span><strong>{metrics.pendingPayments + metrics.initializingPayments}</strong><small>{metrics.initializingPayments} initializing</small></div>
            <div><span className="status-pill status-failed">Failed</span><strong>{metrics.failedPayments}</strong><small>Review provider references in Payments</small></div>
          </div> : <div className="platform-section-loading">Payment summary unavailable.</div>}
          <button className="button button-outline platform-inline-link" type="button" onClick={() => setSection("payments")}>Open payments <ArrowRight size={15} /></button>
        </section>
      </div>
    </>}

    {section === "users" && <section className="panel platform-admin-section">
      <div className="panel-heading"><div><h2>User management</h2><p>Review account and circle activity. Suspending revokes sessions; allowlisted platform administrators are protected.</p></div></div>
      <form className="platform-search-form" onSubmit={(event) => {
        event.preventDefault();
        setUserPage(1);
        setUserQuery(userSearch.trim());
      }}>
        <label className="screen-search"><Search size={16} /><span className="sr-only">Search users</span>
          <input value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Search name or email" /></label>
        <label className="platform-filter-label">Status<select aria-label="Filter users by status" value={userStatus}
          onChange={(event) => { setUserStatus(event.target.value as typeof userStatus); setUserPage(1); }}>
          <option value="">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option>
        </select></label>
        <button className="button button-outline" type="submit">Search</button>
      </form>
      {usersError && <ErrorPanel message={usersError} onRetry={() => setReloadId((current) => current + 1)} />}
      {usersLoading && !users.length ? <div className="platform-section-loading">Loading users…</div>
        : users.length ? <div className="platform-table-wrap"><table className="platform-table">
          <thead><tr><th scope="col">User</th><th scope="col">Status / role</th><th scope="col">Joined</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{users.map((user) => <tr key={user.id}>
            <td><strong>{user.name}</strong><small>{user.email}</small></td>
            <td><span className={`status-pill status-${user.status}`}>{user.status}</span>
              {user.isPlatformAdmin && <span className="admin-pill">Platform admin</span>}</td>
            <td>{prettyDate(user.createdAt)}</td>
            <td className="platform-row-actions"><button className="button button-outline platform-action" type="button"
              onClick={() => { setSelectedUser(null); setSelectedUserId(user.id); }}>View</button>
              {user.isPlatformAdmin ? <span className="platform-protected-label">Protected</span>
                : <button className="button button-outline platform-action" type="button" disabled={savingId === user.id}
                  onClick={() => openAction({ kind: "user", user, status: user.status === "suspended" ? "active" : "suspended" })}>
                  {user.status === "suspended" ? "Reactivate" : "Suspend"}</button>}</td>
          </tr>)}</tbody>
        </table></div> : !usersError && <div className="empty-inline"><h3>No matching users</h3><p>Try a different name or status.</p></div>}
      <PlatformPagination page={userPage} total={userTotal} pageSize={25} onChange={setUserPage} />
    </section>}

    {section === "userReport" && <div className="platform-user-report">
      <section className="panel platform-admin-section platform-report-filter-panel">
        <div className="panel-heading"><div><h2>User reports</h2>
          <p>Account, savings-circle, contribution, payout, payment, and notification activity in one report.</p></div></div>
        <form className="platform-report-filters" onSubmit={(event) => {
          event.preventDefault();
          if (Boolean(reportFromInput) !== Boolean(reportToInput)) {
            notify("Choose both dates, or clear both dates for an all-time report.", "error");
            return;
          }
          if (reportFromInput && reportToInput && reportFromInput > reportToInput) {
            notify("The end date must be on or after the start date.", "error");
            return;
          }
          setReportQuery(reportSearch.trim());
          setReportStatus(reportStatusInput);
          setReportFrom(reportFromInput);
          setReportTo(reportToInput);
          setUserReportPage(1);
        }}>
          <label className="platform-report-search">Search accounts
            <input value={reportSearch} onChange={(event) => setReportSearch(event.target.value)} placeholder="Name or email" /></label>
          <label className="platform-filter-label">Account status
            <select value={reportStatusInput} onChange={(event) => setReportStatusInput(event.target.value as typeof reportStatusInput)}>
              <option value="">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option>
            </select></label>
          <label className="platform-filter-label">From date
            <input type="date" value={reportFromInput} required={Boolean(reportToInput)}
              onChange={(event) => setReportFromInput(event.target.value)} /></label>
          <label className="platform-filter-label">To date
            <input type="date" value={reportToInput} required={Boolean(reportFromInput)}
              onChange={(event) => setReportToInput(event.target.value)} /></label>
          <button className="button button-outline" type="submit">Apply filters</button>
          <button className="button button-outline" type="button" onClick={() => {
            setReportFromInput("");
            setReportToInput("");
            setReportFrom("");
            setReportTo("");
            setUserReportPage(1);
          }}>All time</button>
          <button className="button button-primary platform-report-export" type="button" disabled={userReportExporting}
            onClick={() => void downloadUserReport()}><ArrowDownLeft size={15} />{userReportExporting ? "Preparing CSV…" : "Download full CSV"}</button>
        </form>
        <p className="platform-report-note">Activity totals use the selected dates. Circle membership totals are lifetime. Search/status narrow the account table and CSV; summary cards remain platform-wide. The full CSV includes every matching account, not only this page. Last-sign-in tracking starts with this release; earlier login times cannot be reconstructed.</p>
        {userReportError && <ErrorPanel message={userReportError} onRetry={() => setReloadId((current) => current + 1)} />}
      </section>

      {userReportLoading && !userReport ? <div className="platform-section-loading">Preparing user report…</div>
        : userReport && <>
          <section className="platform-report-metrics" aria-label="User report summary">
            <DashboardMetric icon={<Users size={20} />} label="Total accounts" value={String(userReport.metrics.totalUsers)}
              detail={`${userReport.metrics.activeUsers} active · ${userReport.metrics.suspendedUsers} suspended`} tint="green" />
            <DashboardMetric icon={<TrendingUp size={20} />} label="New accounts" value={String(userReport.metrics.newUsers)}
              detail={userReport.range.from ? `${prettyDate(userReport.range.from)} – ${prettyDate(userReport.range.to ?? "")}` : "All time"} tint="green" />
            <DashboardMetric icon={<Users size={20} />} label="Accounts last signed in" value={String(userReport.metrics.lastSignInUsers)}
              detail={userReport.range.from ? "Latest sign-in falls in this period" : "Accounts with a recorded sign-in"} tint="green" />
            <DashboardMetric icon={<Users size={20} />} label="Circle participants" value={String(userReport.metrics.circleParticipants)}
              detail={`${userReport.metrics.platformAdmins} platform administrator${userReport.metrics.platformAdmins === 1 ? "" : "s"}`} tint="green" />
            <DashboardMetric icon={<Coins size={20} />} label="Paid contributions" value={String(userReport.metrics.paidContributions)}
              detail={`${money(userReport.metrics.paidContributionAmount)} recorded`} tint="green" />
            <DashboardMetric icon={<HandCoins size={20} />} label="Payouts" value={String(userReport.metrics.payoutCount)}
              detail={`${money(userReport.metrics.payoutAmount)} recorded`} tint="gold" />
            <DashboardMetric icon={<CreditCard size={20} />} label="Payments" value={String(userReport.metrics.paymentCount)}
              detail={`${userReport.metrics.succeededPayments} succeeded · ${userReport.metrics.failedPayments} failed`} tint="gold" />
            <DashboardMetric icon={<Bell size={20} />} label="Notifications" value={String(userReport.metrics.notificationCount)}
              detail={`${userReport.metrics.unreadNotificationCount} unread`} tint="green" />
            <DashboardMetric icon={<Activity size={20} />} label="Contribution follow-up" value={String(userReport.metrics.pendingContributions + userReport.metrics.missedContributions)}
              detail={`${userReport.metrics.pendingContributions} pending · ${userReport.metrics.missedContributions} missed`} tint="gold" />
          </section>

          <section className="panel platform-admin-section platform-signup-panel">
            <div className="panel-heading"><div><h2>New account registrations</h2>
              <p>{userReport.range.from ? "Registrations within the selected period" : "Monthly registrations over the past 12 months"} · grouped by {userReport.trendUnit}.</p></div></div>
            {userReport.signupTrend.length ? <div className="platform-signup-chart" role="img" aria-label="New account registrations over time">
              {(() => {
                const maxCount = Math.max(1, ...userReport.signupTrend.map((point) => point.count));
                const labelStride = Math.max(1, Math.ceil(userReport.signupTrend.length / 9));
                return userReport.signupTrend.map((point, index) => <div className="platform-signup-column" key={point.date}
                  title={`${prettyDate(point.date)}: ${point.count} new account${point.count === 1 ? "" : "s"}`}>
                  <div className="platform-signup-bar-area"><span>{point.count || ""}</span>
                    <i style={{ height: `${point.count ? Math.max(5, (point.count / maxCount) * 100) : 2}%` }} /></div>
                  <time>{index % labelStride === 0 || index === userReport.signupTrend.length - 1
                    ? new Intl.DateTimeFormat("en-GH", { day: "numeric", month: "short", timeZone: "UTC" })
                      .format(new Date(`${point.date}T00:00:00.000Z`))
                    : ""}</time>
                </div>);
              })()}
            </div> : <div className="empty-inline"><h3>No registration data</h3><p>New accounts will appear in this trend.</p></div>}
          </section>

          <section className="panel platform-admin-section">
            <div className="panel-heading"><div><h2>Account activity details</h2>
              <p>Activity columns follow the selected date range. “Joined” and circle membership counts are lifetime account details.</p></div></div>
            {userReportLoading && <p className="platform-report-updating" role="status">Updating report…</p>}
            {userReport.users.length ? <div className="platform-table-wrap"><table className="platform-table platform-user-report-table">
              <thead><tr><th scope="col">Account</th><th scope="col">Status / role</th><th scope="col">Joined</th><th scope="col">Last sign-in</th>
                <th scope="col">Circles</th><th scope="col">Contributions</th><th scope="col">Paid total</th>
                <th scope="col">Payouts</th><th scope="col">Payments S/P/F</th><th scope="col">Notifications</th>
                <th scope="col">Last recorded activity</th><th scope="col"><span className="sr-only">Details</span></th></tr></thead>
              <tbody>{userReport.users.map((user) => <tr key={user.id}>
                <td><strong>{user.name}</strong><small>{user.email}</small><small className="platform-report-user-id">ID: {user.id}</small></td>
                <td><span className={`status-pill status-${user.status}`}>{user.status}</span>
                  {user.isPlatformAdmin && <span className="admin-pill">Platform admin</span>}</td>
                <td>{prettyDate(user.createdAt)}</td>
                <td>{user.lastLoginAt ? prettyDate(user.lastLoginAt) : "Not recorded yet"}</td>
                <td>{user.circlesJoined} joined<small>{user.circlesAdministered} administered</small></td>
                <td>{user.contributions.paid} paid<small>{user.contributions.pending} pending · {user.contributions.missed} missed</small></td>
                <td>{money(user.contributions.paidAmount)}</td>
                <td>{user.payouts.count}<small>{money(user.payouts.amount)}</small></td>
                <td>{user.payments.succeeded} / {user.payments.pending + user.payments.initializing} / {user.payments.failed}
                  <small>{money(user.payments.succeededAmount)} succeeded</small></td>
                <td>{user.notifications.count}<small>{user.notifications.unread} unread</small></td>
                <td>{user.lastActivityAt ? prettyDate(user.lastActivityAt) : "No recorded activity"}</td>
                <td><button className="button button-outline platform-action" type="button" onClick={() => {
                  setSelectedUser(null);
                  setSelectedUserId(user.id);
                }}>View</button></td>
              </tr>)}</tbody>
            </table></div> : !userReportError && <div className="empty-inline"><h3>No matching accounts</h3>
              <p>Adjust the search or status filter to see other users.</p></div>}
            <PlatformPagination page={userReportPage} total={userReport.total} pageSize={userReport.pageSize} onChange={setUserReportPage} />
          </section>
        </>}
    </div>}

    {section === "circles" && <section className="panel platform-admin-section">
      <div className="panel-heading"><div><h2>Circle management</h2><p>Inspect members, contribution completion, and payout progress. Archiving preserves every existing record.</p></div></div>
      <form className="platform-search-form" onSubmit={(event) => {
        event.preventDefault();
        setCirclePage(1);
        setCircleQuery(circleSearch.trim());
      }}>
        <label className="screen-search"><Search size={16} /><span className="sr-only">Search circles</span>
          <input value={circleSearch} onChange={(event) => setCircleSearch(event.target.value)} placeholder="Search circle or admin name" /></label>
        <label className="platform-filter-label">Status<select aria-label="Filter circles by status" value={circleStatus}
          onChange={(event) => { setCircleStatus(event.target.value as typeof circleStatus); setCirclePage(1); }}>
          <option value="">All statuses</option><option value="active">Active</option><option value="completed">Completed</option><option value="archived">Archived</option>
        </select></label>
        <button className="button button-outline" type="submit">Search</button>
      </form>
      {circlesError && <ErrorPanel message={circlesError} onRetry={() => setReloadId((current) => current + 1)} />}
      {circlesLoading && !circles.length ? <div className="platform-section-loading">Loading circles…</div>
        : circles.length ? <div className="platform-table-wrap"><table className="platform-table">
          <thead><tr><th scope="col">Circle</th><th scope="col">Status</th><th scope="col">Members</th><th scope="col">Payouts</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{circles.map((circle) => <tr key={circle.id}>
            <td><strong>{circle.name}</strong><small>Admin: {circle.adminName} · {money(circle.amount)} per member</small></td>
            <td><span className={`status-pill status-${circle.status}`}>{circle.status}</span></td>
            <td>{circle.memberCount}</td><td>{circle.payoutCount}</td>
            <td className="platform-row-actions"><button className="button button-outline platform-action" type="button"
              onClick={() => { setSelectedCircle(null); setSelectedCircleId(circle.id); }}>Inspect</button>
              <button className="button button-outline platform-action" type="button" disabled={savingId === circle.id}
                onClick={() => openAction({ kind: "circle", circle, status: circle.status === "archived" ? "active" : "archived" })}>
                {circle.status === "archived" ? "Restore" : "Archive"}</button></td>
          </tr>)}</tbody>
        </table></div> : !circlesError && <div className="empty-inline"><h3>No matching circles</h3><p>Try another circle name, admin, or status.</p></div>}
      <PlatformPagination page={circlePage} total={circleTotal} pageSize={25} onChange={setCirclePage} />
    </section>}

    {section === "payments" && <section className="panel platform-admin-section">
      <div className="panel-heading"><div><h2>Payment monitoring</h2><p>Provider transaction status for contribution checkout. This portal does not edit payment or payout records.</p></div></div>
      <form className="platform-search-form" onSubmit={(event) => {
        event.preventDefault();
        setPaymentPage(1);
        setPaymentQuery(paymentSearch.trim());
      }}>
        <label className="screen-search"><Search size={16} /><span className="sr-only">Search payments</span>
          <input value={paymentSearch} onChange={(event) => setPaymentSearch(event.target.value)} placeholder="Search reference, user, or circle" /></label>
        <label className="platform-filter-label">Status<select aria-label="Filter payments by status" value={paymentStatus}
          onChange={(event) => { setPaymentStatus(event.target.value as typeof paymentStatus); setPaymentPage(1); }}>
          <option value="">All statuses</option><option value="initializing">Initializing</option><option value="pending">Pending</option>
          <option value="succeeded">Succeeded</option><option value="failed">Failed</option>
        </select></label>
        <button className="button button-outline" type="submit">Search</button>
      </form>
      {paymentsError && <ErrorPanel message={paymentsError} onRetry={() => setReloadId((current) => current + 1)} />}
      {paymentsLoading && !payments.length ? <div className="platform-section-loading">Loading payments…</div>
        : payments.length ? <div className="platform-table-wrap"><table className="platform-table">
          <thead><tr><th scope="col">Transaction</th><th scope="col">Account / circle</th><th scope="col">Amount</th><th scope="col">Status</th><th scope="col">Created</th></tr></thead>
          <tbody>{payments.map((payment) => <tr key={payment.id}>
            <td><code className="platform-payment-reference">{payment.reference}</code><small>Round {payment.round ?? "—"}</small></td>
            <td><strong>{payment.customerName}</strong><small>{payment.customerEmail} · {payment.circleName}</small></td>
            <td>{money(payment.amount)}</td>
            <td><span className={`status-pill status-${payment.status}`}>{payment.status}</span></td>
            <td>{prettyDate(payment.createdAt)}</td>
          </tr>)}</tbody>
        </table></div> : !paymentsError && <div className="empty-inline"><h3>No matching payments</h3><p>Try another reference or status.</p></div>}
      <PlatformPagination page={paymentPage} total={paymentTotal} pageSize={25} onChange={setPaymentPage} />
    </section>}

    {section === "audit" && <section className="panel platform-admin-section">
      <div className="panel-heading"><div><h2>Admin activity</h2><p>Account suspension/reactivation and circle archive/restore actions, including who performed them and why.</p></div></div>
      {auditError && <ErrorPanel message={auditError} onRetry={() => setReloadId((current) => current + 1)} />}
      {auditLoading && !auditRecords.length ? <div className="platform-section-loading">Loading admin activity…</div>
        : auditRecords.length ? <div className="platform-table-wrap"><table className="platform-table platform-audit-table">
          <thead><tr><th scope="col">Action</th><th scope="col">Administrator</th><th scope="col">Reason</th><th scope="col">When</th></tr></thead>
          <tbody>{auditRecords.map((record) => <tr key={record.id}>
            <td><strong>{record.action.replaceAll("_", " ")}</strong><small>{record.targetType}: {record.targetName} · {record.previousStatus} → {record.status}</small></td>
            <td>{record.actorName}</td><td className="platform-audit-reason">{record.reason}</td><td>{prettyDate(record.createdAt)}</td>
          </tr>)}</tbody>
        </table></div> : !auditError && <div className="empty-inline"><h3>No administrator actions yet</h3><p>Reasoned account and circle changes will be recorded here.</p></div>}
      <PlatformPagination page={auditPage} total={auditTotal} pageSize={25} onChange={setAuditPage} />
    </section>}

    {pendingAction && <CircleDialog
      title={pendingAction.kind === "user"
        ? pendingAction.status === "suspended" ? "Suspend user account" : "Reactivate user account"
        : pendingAction.status === "archived" ? "Archive circle" : "Restore circle"}
      description={pendingAction.kind === "user"
        ? `${pendingAction.status === "suspended" ? `${pendingAction.user.name} will be signed out and unable to sign in until reactivated.` : `${pendingAction.user.name} will be able to sign in again.`}`
        : `${pendingAction.status === "archived" ? `${pendingAction.circle.name} will no longer accept circle activity.` : `${pendingAction.circle.name} will be restored to its active or completed state.`}`}
      onClose={() => setPendingAction(null)}>
      <form className="dialog-form" onSubmit={(event) => void submitAction(event)}>
        <label className="form-label">Reason for this action<textarea value={actionReason} onChange={(event) => setActionReason(event.target.value)}
          required minLength={5} maxLength={500} rows={3} placeholder="Add a concise reason for the audit record" /></label>
        <p className="form-hint">The acting administrator, affected record, status change, and reason are recorded in Admin activity.</p>
        {actionError && <p className="form-error" role="alert">{actionError}</p>}
        <div className="dialog-actions"><button className="button button-outline" type="button" onClick={() => setPendingAction(null)}>Cancel</button>
          <button className="button button-primary" type="submit" disabled={Boolean(savingId) || actionReason.trim().length < 5}>
            {savingId ? "Saving…" : "Confirm action"}</button></div>
      </form>
    </CircleDialog>}

    {selectedUserId && <CircleDialog wide title="User account" description="Account and savings-circle activity. Passwords and authentication credentials are never exposed." onClose={() => setSelectedUserId("")}>
      {userDetailLoading ? <div className="platform-section-loading">Loading account details…</div>
        : userDetailError ? <ErrorPanel message={userDetailError} onRetry={() => setReloadId((current) => current + 1)} />
          : selectedUser && <div className="platform-detail-content">
            <div className="platform-detail-heading"><div><strong>{selectedUser.user.name}</strong><span>{selectedUser.user.email}</span></div>
              <span className={`status-pill status-${selectedUser.user.status}`}>{selectedUser.user.status}</span></div>
            <p className="platform-detail-caption">Joined {prettyDate(selectedUser.user.createdAt)} · {selectedUser.user.isPlatformAdmin ? "Platform administrator" : "Standard account"}</p>
            <h3>Circle participation</h3>
            {selectedUser.circles.length ? <div className="platform-table-wrap"><table className="platform-table">
              <thead><tr><th scope="col">Circle</th><th scope="col">Role / order</th><th scope="col">Contributions</th><th scope="col">Payouts</th></tr></thead>
              <tbody>{selectedUser.circles.map((circle) => <tr key={circle.id}>
                <td><strong>{circle.name}</strong><small>{circle.status} · {money(circle.amount)} per round</small></td>
                <td>{circle.isAdmin ? "Circle admin" : `Position ${circle.payoutPosition}`}</td>
                <td>{circle.paidContributions}/{circle.contributions} paid · {money(circle.contributionAmount)}</td>
                <td>{circle.payouts} · {money(circle.payoutAmount)}</td>
              </tr>)}</tbody>
            </table></div> : <div className="empty-inline"><h3>No circles yet</h3><p>This account has not joined a savings circle.</p></div>}
          </div>}
    </CircleDialog>}

    {selectedCircleId && <CircleDialog wide title="Circle overview" description="Membership and recorded contribution/payout progress. Invite codes are intentionally not shown." onClose={() => setSelectedCircleId("")}>
      {circleDetailLoading ? <div className="platform-section-loading">Loading circle details…</div>
        : circleDetailError ? <ErrorPanel message={circleDetailError} onRetry={() => setReloadId((current) => current + 1)} />
          : selectedCircle && <div className="platform-detail-content">
            <div className="platform-detail-heading"><div><strong>{selectedCircle.circle.name}</strong><span>Admin: {selectedCircle.circle.adminName}</span></div>
              <span className={`status-pill status-${selectedCircle.circle.status}`}>{selectedCircle.circle.status}</span></div>
            <div className="platform-detail-stat-row"><span>{selectedCircle.circle.memberCount} members</span><span>{selectedCircle.circle.contributionCount} contribution records</span>
              <span>{selectedCircle.circle.payoutCount} payouts</span><span>{money(selectedCircle.circle.amount)} per member / round</span></div>
            <h3>Members and progress</h3>
            {selectedCircle.circle.members.length ? <div className="platform-table-wrap"><table className="platform-table">
              <thead><tr><th scope="col">Member</th><th scope="col">Order</th><th scope="col">Contributions</th><th scope="col">Payouts</th></tr></thead>
              <tbody>{selectedCircle.circle.members.map((member) => <tr key={member.id}>
                <td><strong>{member.name}</strong><small>{member.isAdmin ? "Circle admin · " : ""}{member.userStatus}</small></td>
                <td>{member.payoutPosition}</td>
                <td>{member.paidContributions} paid · {member.pendingContributions} pending · {member.missedContributions} missed</td>
                <td>{member.payouts} · {money(member.payoutAmount)}</td>
              </tr>)}</tbody>
            </table></div> : <div className="empty-inline"><h3>No members</h3><p>This circle does not currently have any memberships.</p></div>}
          </div>}
    </CircleDialog>}
  </section>;
}

function PlatformPagination({ page, total, pageSize, onChange }: {
  page: number; total: number; pageSize: number; onChange: (page: number) => void;
}) {
  const pages = Math.ceil(total / pageSize);
  if (pages <= 1) return null;
  return <div className="platform-pagination">
    <span>Page {page} of {pages} · {total} records</span>
    <div><button className="button button-outline" type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
      <button className="button button-outline" type="button" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button></div>
  </div>;
}

function SettingsPage() {
  return <section className="page-content screen-page">
    <div className="page-heading"><p className="eyebrow">PREFERENCES</p><h1>Settings</h1>
      <p className="page-subtitle">Manage your account and the app’s available preferences.</p></div>
    <div className="settings-sections">
      <section className="panel settings-section"><div className="panel-heading"><div><h2>Account Settings</h2><p>Keep your account secure and up to date.</p></div></div>
        <a className="settings-row" href="#/profile"><span className="settings-icon"><Users size={18} /></span>
          <span><strong>Profile Information</strong><small>Update your name, email and profile photo.</small></span><ArrowRight size={17} /></a>
        <a className="settings-row" href="#/profile"><span className="settings-icon"><ShieldCheck size={18} /></span>
          <span><strong>Change Password</strong><small>Update your password from account settings.</small></span><ArrowRight size={17} /></a>
        <a className="settings-row" href="#/notifications"><span className="settings-icon"><Bell size={18} /></span>
          <span><strong>Notification Activity</strong><small>View updates based on recorded circle activity.</small></span><ArrowRight size={17} /></a>
      </section>
      <section className="panel settings-section"><div className="panel-heading"><div><h2>App Preferences</h2><p>Current options for this deployment.</p></div></div>
        <div className="settings-row settings-row-static"><span className="settings-icon"><BookOpen size={18} /></span>
          <span><strong>Language</strong><small>English (Ghana)</small></span><span className="settings-value">Default</span></div>
        <div className="settings-row settings-row-static"><span className="settings-icon"><Settings size={18} /></span>
          <span><strong>Theme</strong><small>Light theme is the only theme available.</small></span><span className="settings-value">Light</span></div>
      </section>
      <section className="panel settings-section"><div className="panel-heading"><div><h2>Support</h2><p>Find answers or learn how payments work.</p></div></div>
        <a className="settings-row" href="#/help"><span className="settings-icon"><CircleHelp size={18} /></span>
          <span><strong>Help Center</strong><small>Answers about circles, contributions and payouts.</small></span><ArrowRight size={17} /></a>
        <a className="settings-row" href="#/payment-methods"><span className="settings-icon"><CreditCard size={18} /></span>
          <span><strong>Payment Methods</strong><small>Check hosted checkout availability and payout handling.</small></span><ArrowRight size={17} /></a>
      </section>
    </div>
  </section>;
}

type HelpCategory =
  | "Getting started"
  | "Circles & members"
  | "Contributions & payouts"
  | "Payments & safety"
  | "Account & security";

type HelpArticle = { category: HelpCategory; title: string; answer: string };

const helpArticles: HelpArticle[] = [
  {
    category: "Getting started",
    title: "What is SusuCircle?",
    answer: "SusuCircle helps a savings group keep one shared record of its members, contribution rounds and payout turns. Your group still agrees on its own rules and coordinates payouts together.",
  },
  {
    category: "Getting started",
    title: "How do I create a circle?",
    answer: "Sign in, open My Circles and choose Create a circle. Add a name, contribution amount, frequency and first round date. You can invite members after the circle is created.",
  },
  {
    category: "Getting started",
    title: "How do I join a circle?",
    answer: "Ask a circle admin for its invite code. Sign in or create an account, choose Join a Circle and enter the code to join.",
  },
  {
    category: "Circles & members",
    title: "How do I invite people to my circle?",
    answer: "A circle admin can share the circle's invite code from its details. Each person should sign in to their own account and use Join a Circle with that code.",
  },
  {
    category: "Circles & members",
    title: "How are contribution dates calculated?",
    answer: "The circle's frequency and start date determine its round dates. Dates use the Africa/Accra calendar, and the saved schedule is updated when the circle's schedule or membership changes.",
  },
  {
    category: "Circles & members",
    title: "Who manages the circle and payout order?",
    answer: "The circle admin manages circle details and member records. The group should agree on payout order together; the admin can record each payout in the circle after it has been arranged.",
  },
  {
    category: "Contributions & payouts",
    title: "How do I record a contribution?",
    answer: "Open the circle and its Contributions section to review round records. Circle admins can add or update a contribution after confirming the payment with the member.",
  },
  {
    category: "Contributions & payouts",
    title: "Are payouts sent automatically?",
    answer: "No. SusuCircle records payout turns, but does not transfer money to members. The group arranges each payout directly and the circle admin records it in the app.",
  },
  {
    category: "Payments & safety",
    title: "How do online payments work?",
    answer: "If hosted checkout is enabled, a member can pay their own pending contribution through Paystack. Checkout availability depends on the service configuration. SusuCircle does not store card or mobile-money details.",
  },
  {
    category: "Payments & safety",
    title: "What should I do if a payment is still pending?",
    answer: "Check the contribution record and allow time for the payment provider to confirm it. If it remains pending after payment, contact support with the circle, round and payment reference. Do not share your PIN or one-time code.",
  },
  {
    category: "Payments & safety",
    title: "How can I keep my account safe?",
    answer: "Use a unique password, sign out on shared devices, and never share your password, payment PIN or one-time codes. SusuCircle support will not ask you to disclose them.",
  },
  {
    category: "Account & security",
    title: "How can I reset my password?",
    answer: "Choose Forgot password on the sign-in screen and enter your account email. If email delivery is configured, you will receive a one-time reset link.",
  },
  {
    category: "Account & security",
    title: "How do I update my profile or photo?",
    answer: "Open your account settings from the profile menu. You can update your profile details and upload or remove your profile photo there.",
  },
  {
    category: "Account & security",
    title: "How do I sign out?",
    answer: "Choose Sign out at the bottom of the navigation menu. Your session is cleared from this device.",
  },
];

const helpCategories: ("All topics" | HelpCategory)[] = [
  "All topics",
  "Getting started",
  "Circles & members",
  "Contributions & payouts",
  "Payments & safety",
  "Account & security",
];

function HelpPage({ isSignedIn }: { isSignedIn: boolean }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<(typeof helpCategories)[number]>("All topics");
  const [ticketLoading, setTicketLoading] = useState(false);
  const [ticketId, setTicketId] = useState("");
  const [ticketError, setTicketError] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
    if (params.get("section") === "faqs") {
      document.getElementById("help-faqs")?.scrollIntoView({ block: "start" });
    }
  }, []);

  async function submitTicket(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setTicketLoading(true);
    setTicketError("");
    setTicketId("");
    try {
      const result = await api.submitSupportTicket({
        subject: String(form.get("subject")).trim(),
        message: String(form.get("message")).trim(),
      });
      setTicketId(result.ticketId);
      formElement.reset();
    } catch (cause) {
      setTicketError(errorText(cause));
    } finally {
      setTicketLoading(false);
    }
  }
  const query = search.trim().toLowerCase();
  const filtered = helpArticles.filter((item) =>
    (category === "All topics" || item.category === category)
    && `${item.category} ${item.title} ${item.answer}`.toLowerCase().includes(query));
  return <section className="page-content screen-page">
    {!isSignedIn && <div className="help-public-header"><Logo href="#/" /><a className="back-link" href="#/">Back to home</a></div>}
    <header className="help-hero">
      <div className="help-hero-copy"><p className="eyebrow">YOUR SUSUCIRCLE GUIDE</p><h1>Help Centre</h1>
        <p>Find clear answers about setting up a circle, keeping contribution records and coordinating payouts.</p>
        <div className="help-hero-actions">{isSignedIn
          ? <><a className="button button-primary" href="#/circles/new">Create a circle <ArrowRight size={16} /></a>
            <a className="button button-outline" href="#/circles/join">Join a circle</a></>
          : <><a className="button button-primary" href="#/register">Get started <ArrowRight size={16} /></a>
            <a className="button button-outline" href="#/login">Sign in</a></>}
        </div>
      </div>
      <aside className="help-guide-card"><span><BookOpen size={22} /></span>
        <div><strong>How SusuCircle works</strong>
          <p>Your group sets its rules. The app helps everyone keep a shared record of rounds, contributions and payout turns.</p></div>
      </aside>
    </header>
    <HowItWorksSection />
    <section className="panel help-panel" id="help-faqs" aria-labelledby="help-faq-heading">
      <div className="help-faq-heading"><div><p className="eyebrow">QUICK ANSWERS</p><h2 id="help-faq-heading">Frequently asked questions</h2></div>
        <span className="help-result-count" aria-live="polite">{filtered.length} {filtered.length === 1 ? "answer" : "answers"}</span>
      </div>
      <label className="screen-search help-search"><Search size={17} /><span className="sr-only">Search help articles</span>
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by topic or question" /></label>
      <div className="help-category-list" role="group" aria-label="Filter help by topic">
        {helpCategories.map((item) => <button key={item} type="button" className={`help-category${category === item ? " help-category-active" : ""}`}
          aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}
      </div>
      <div className="help-topic-list" aria-live="polite">{filtered.map((item) =>
        <details className="help-topic" key={item.title}>
          <summary><span className="help-topic-copy"><strong>{item.title}</strong><small>{item.category}</small></span><ChevronDown size={17} /></summary>
          <p>{item.answer}</p>
        </details>)}
        {filtered.length === 0 && <div className="help-no-results"><CircleHelp size={21} />
          <p>No answers match that search.</p><button className="text-button" type="button" onClick={() => { setSearch(""); setCategory("All topics"); }}>Clear filters</button>
        </div>}
      </div>
    </section>
    <section className="panel help-support-panel">
      <div className="help-support-copy"><span className="help-support-icon"><CircleHelp size={22} /></span>
        <p className="eyebrow">PERSONALIZED SUPPORT</p><h2>Contact Support</h2>
        <p>{isSignedIn
          ? "Send our team a support request. Include the circle and round if your question is about a contribution."
          : "Sign in to send our team a support request. You can browse all help articles without an account."}</p>
        {!isSignedIn && <div className="help-support-actions"><a className="button button-primary" href="#/login">Sign in to contact support <ArrowRight size={16} /></a>
          <a className="button button-quiet" href="#/">Back to home</a></div>}
      </div>
      {isSignedIn && <form className="support-form" onSubmit={(event) => void submitTicket(event)}>
        <label className="form-label">Subject<input name="subject" required minLength={5} maxLength={120} placeholder="What do you need help with?" /></label>
        <label className="form-label">Message<textarea name="message" required minLength={20} maxLength={4000} rows={4} placeholder="Describe the issue and the steps you took." /></label>
        {ticketError && <p className="form-error" role="alert">{ticketError}</p>}
        {ticketId && <p className="form-success" role="status">Request queued. Ticket reference: {ticketId}</p>}
        <button className="button button-primary" type="submit" disabled={ticketLoading}>
          {ticketLoading ? "Sending…" : "Submit support request"} <ArrowRight size={16} />
        </button>
      </form>}
    </section>
  </section>;
}

function HowItWorksSection({ className = "" }: { className?: string }) {
  const steps = [
    { title: "Create or join a circle", detail: "Start a circle with your group or join one using an invite code from its admin." },
    { title: "Agree on the plan", detail: "Set the contribution amount and schedule, then agree as a group on payout order." },
    { title: "Keep records together", detail: "Members and admins can follow each round and record contributions as they are confirmed." },
    { title: "Arrange each payout", detail: "Members coordinate payouts directly. The admin records each completed turn in SusuCircle." },
  ];
  return <section className={`panel help-how-it-works${className ? ` ${className}` : ""}`} aria-labelledby="how-it-works-heading">
    <div className="help-how-heading"><p className="eyebrow">HOW IT WORKS</p>
      <h2 id="how-it-works-heading">A simple way to save together</h2>
      <p>SusuCircle keeps your group’s plan and progress easy to follow.</p>
    </div>
    <ol className="help-step-list">{steps.map((step, index) =>
      <li className="help-step" key={step.title}>
        <span className="help-step-number">{String(index + 1).padStart(2, "0")}</span>
        <h3>{step.title}</h3><p>{step.detail}</p>
      </li>)}
    </ol>
  </section>;
}

function LegalPage({ type }: { type: "privacy" | "terms" }) {
  const isPrivacy = type === "privacy";
  return <section className="page-content screen-page legal-page">
    <a className="back-link" href="#/"><ArrowLeft size={16} /> Back to home</a>
    <div className="page-heading"><p className="eyebrow">SUSUCIRCLE INFORMATION</p>
      <h1>{isPrivacy ? "Privacy Policy" : "Terms & Conditions"}</h1>
      <p className="page-subtitle">{isPrivacy
        ? "A plain-language overview of the information SusuCircle uses to provide the service."
        : "The basic terms for using SusuCircle to coordinate a savings group."}</p>
    </div>
    <article className="panel legal-panel">
      {isPrivacy ? <>
        <h2>Information used by the service</h2>
        <p>SusuCircle uses account details such as your name and email address, circle membership, contribution and payout records, and any support message you submit.</p>
        <h2>How information is used</h2>
        <p>This information is used to operate accounts, show circle activity to the relevant members, keep records in sync, protect the service, and respond to support requests.</p>
        <h2>Service providers</h2>
        <p>Depending on configuration, the service uses hosting and database providers, Resend for email delivery, and Paystack for hosted checkout. Payment credentials are entered with the payment provider and are not stored by SusuCircle.</p>
        <h2>Account and support data</h2>
        <p>Your sign-in token is kept in this browser session. When email delivery is configured, support messages are sent to the support inbox set privately by the service operator; its contact details are not published on this site.</p>
        <h2>Questions about your information</h2>
        <p>Sign in and use Contact Support in the Help Centre to ask about your account or information.</p>
      </> : <>
        <h2>What SusuCircle does</h2>
        <p>SusuCircle is a record-keeping and coordination tool for rotating savings groups. It is not a bank, does not hold group funds, and does not guarantee that members will make contributions.</p>
        <h2>Group decisions and records</h2>
        <p>Group members are responsible for agreeing on contribution amounts, schedules and payout order. Keep records accurate and confirm payments and payouts with the people involved.</p>
        <h2>Payments and payouts</h2>
        <p>When enabled, hosted contribution checkout is provided by Paystack. SusuCircle does not automatically transfer funds to circle members; payouts are arranged between members and recorded in the app.</p>
        <h2>Accounts and acceptable use</h2>
        <p>Keep your account credentials private and use the service only for lawful purposes. You are responsible for activity recorded through your account.</p>
        <h2>Availability and updates</h2>
        <p>Features and availability may change as the service develops.</p>
      </>}
      <p className="legal-draft-note">These plain-language pages are drafts, not legal advice. Review them for local legal requirements before production use.</p>
      <a className="button button-outline legal-help-link" href="#/help">Visit the Help Centre <ArrowRight size={16} /></a>
    </article>
  </section>;
}

function PaymentMethodsPage() {
  const [config, setConfig] = useState<{ enabled: boolean; currency: string; payoutsAreManual: boolean } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api.getPaymentConfig().then((result) => {
      if (active) setConfig(result);
    }).catch((cause: unknown) => {
      if (active) setError(errorText(cause));
    });
    return () => { active = false; };
  }, []);
  return <section className="page-content screen-page">
    <a className="back-link" href="#/settings"><ArrowLeft size={16} /> Settings</a>
    <div className="page-heading"><p className="eyebrow">SECURE CONTRIBUTIONS</p><h1>Payment Methods</h1>
      <p className="page-subtitle">Pay contributions through hosted checkout when it is enabled.</p></div>
    <section className="panel payment-methods-panel">
      <span className="payment-methods-icon"><CreditCard size={25} /></span>
      <h2>{config?.enabled ? "Paystack hosted checkout" : "Online checkout is not enabled"}</h2>
      <p>{config?.enabled
        ? `Members can open a secure Paystack checkout to pay their own pending contribution in ${config.currency}. Payment details are entered on Paystack and are not stored by SusuCircle.`
        : "When the service administrator configures Paystack, members can pay their own pending contributions through hosted checkout. Until then, record payments arranged directly between members."}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      {config && <div className={`integration-status${config.enabled ? " integration-status-enabled" : ""}`}>
        <span className="integration-status-dot" />{config.enabled ? "Paystack is ready" : "Paystack is not configured"}
      </div>}
      <p className="payment-manual-note">Charges settle to the Paystack merchant account configured for this service. SusuCircle does not automatically transfer funds to a circle member; the admin must arrange and record payouts separately.</p>
      <div className="payment-safety-note"><ShieldCheck size={18} /><span>Never share a PIN, password or one-time code with another member or in this app.</span></div>
      <a className="button button-primary" href="#/circles">Open my circles <ArrowRight size={16} /></a>
    </section>
  </section>;
}

function PaymentReturnPage({ reference }: { reference: string }) {
  const [status, setStatus] = useState<"succeeded" | "failed" | "pending" | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    if (!reference) {
      setError("The payment reference is missing. Return to your circle and retry checkout.");
      setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    setError("");
    api.verifyPayment(reference).then(({ status: result }) => {
      if (active) setStatus(result);
    }).catch((cause: unknown) => {
      if (active) setError(errorText(cause));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [reference, attempt]);

  return <section className="page-content result-page">
    <article className={`result-card${status === "failed" || error ? " result-error" : ""}`}>
      <span className="result-icon">{status === "succeeded" ? <Check size={34} /> : <CreditCard size={30} />}</span>
      <p className="eyebrow">PAYMENT STATUS</p>
      <h1>{loading ? "Confirming your payment…" : status === "succeeded" ? "Contribution paid" : status === "failed" ? "Payment not completed" : "Payment pending"}</h1>
      <p>{loading ? "We’re checking the transaction with Paystack." : error || (status === "succeeded"
        ? "Your contribution is recorded as paid."
        : status === "failed" ? "You can return to your circle and try checkout again." : "Paystack has not confirmed this payment yet. You can check again shortly.")}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="payment-return-actions">
        {status === "pending" && <button className="button button-outline" disabled={loading} onClick={() => setAttempt((value) => value + 1)}>Check again</button>}
        <a className="button button-primary" href="#/transactions">View transactions <ArrowRight size={16} /></a>
        <a className="text-button" href="#/circles">Back to my circles</a>
      </div>
    </article>
  </section>;
}

function ResultPage({ type, circleId }: { type: "success" | "error"; circleId?: string }) {
  const success = type === "success";
  return <section className="page-content result-page">
    <article className={`result-card result-${type}`}>
      <span className="result-icon">{success ? <Check size={34} /> : <CircleHelp size={34} />}</span>
      <p className="eyebrow">{success ? "ALL SET" : "PLEASE TRY AGAIN"}</p>
      <h1>{success ? "Success!" : "Something went wrong."}</h1>
      <p>{success ? "Your action was completed successfully." : "We couldn’t complete that request. Your existing account and circle data are unchanged."}</p>
      <a className="button button-primary" href={success && circleId ? `#/circle/${encodeURIComponent(circleId)}` : "#/dashboard"}>
        {success && circleId ? "Continue to circle" : "Back to overview"} <ArrowRight size={16} />
      </a>
    </article>
  </section>;
}

function DashboardNotificationSummary() {
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [reloadId, setReloadId] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    api.getNotifications().then((result) => {
      if (active) setUnreadCount(result.unreadCount);
    }).catch((cause: unknown) => {
      if (active) setError(errorText(cause));
    });
    return () => { active = false; };
  }, [reloadId]);
  return <section className="dashboard-notification-summary" aria-label="Notification summary">
    <span className="dashboard-notification-icon"><Bell size={18} /></span>
    <div><strong>Notifications</strong><p>{error || (unreadCount === null ? "Checking your inbox…" :
      unreadCount > 0 ? `${unreadCount} unread update${unreadCount === 1 ? "" : "s"} from your circles.` : "You’re all caught up.")}</p></div>
    {error && <button className="dashboard-text-button" type="button" onClick={() => setReloadId((current) => current + 1)}>Retry</button>}
    <a className="button button-outline" href="#/notifications">Open inbox <ArrowRight size={15} /></a>
  </section>;
}

function DashboardMetric({ icon, label, value, detail, tint, trend = null }: {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
  tint: "green" | "gold";
  trend?: "up" | "down" | null;
}) {
  return <article className="dashboard-metric">
    <span className={`dashboard-metric-icon dashboard-metric-${tint}`}>{icon}</span>
    <div className="dashboard-metric-copy">
      <p>{label}</p><strong>{value}</strong>
      <small className={trend === "down" ? "metric-trend-down" : trend ? "metric-trend-up" : ""}>
        {trend === "up" ? <TrendingUp size={14} /> : trend === "down" ? <TrendingDown size={14} /> : null}{detail}
      </small>
    </div>
  </article>;
}

function DashboardCircleCard({ snapshot }: { snapshot: CircleSnapshot }) {
  const { circle, members, contributions } = snapshot;
  const round = currentRound(circle);
  const memberCount = members.length || circle.memberCount;
  const roundPayments = contributions.filter((contribution) =>
    contribution.round === round && contribution.status === "paid");
  const percent = memberCount ? Math.min(100, Math.round((roundPayments.length / memberCount) * 100)) : 0;
  const collected = roundPayments.reduce((sum, contribution) => sum + contribution.amount, 0);
  const roundDate = circle.status === "active" ? scheduledRoundDate(circle, round) : null;

  return <article className="dashboard-circle-card">
    <div className="dashboard-progress-ring" role="progressbar" aria-label={`${circle.name} round ${round} contributions`}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
      style={{ background: `conic-gradient(#18844a ${percent}%, #e6f2e8 ${percent}% 100%)` }}>
      <span>{percent}%</span>
    </div>
    <div className="dashboard-circle-info">
      <div className="dashboard-circle-title"><h3>{circle.name}</h3>
        <span className={`status-pill status-${circle.status}`}>{circle.status}</span></div>
      <p className="dashboard-circle-meta">{memberCount} {memberCount === 1 ? "member" : "members"} <span>·</span>{" "}
        {circle.frequency === "biweekly" ? "Every 2 weeks" : `${circle.frequency[0].toUpperCase()}${circle.frequency.slice(1)}`} contributions</p>
      <div className="dashboard-round-heading"><strong>Round progress</strong><span>Round {round} of {memberCount}</span></div>
      <div className="dashboard-round-track" role="presentation"><span style={{ width: `${percent}%` }} /></div>
      <p className="dashboard-round-total"><strong>{money(collected)}</strong> / {money(circle.amount * memberCount)} collected</p>
    </div>
    <div className="dashboard-circle-next">
      <span className="dashboard-circle-trophy"><Trophy size={23} /></span>
      <small>{circle.status === "active" ? "Est. round date" : circle.status === "completed" ? "Circle complete" : "Circle archived"}</small>
      <strong>{roundDate ? shortDate(roundDate) : circle.status === "completed" ? "All rounds recorded" : "No active schedule"}</strong>
      <a href={`#/circle/${encodeURIComponent(circle.id)}`} className="button button-primary">View details <ArrowRight size={15} /></a>
    </div>
  </article>;
}

function SavingsOverview({ contributions, range, onRangeChange }: {
  contributions: Contribution[];
  range: SavingsRange;
  onRangeChange: (range: SavingsRange) => void;
}) {
  const buckets = buildSavingsBuckets(contributions, range);
  const maxAmount = Math.max(...buckets.map((bucket) => bucket.amount));
  const scale = maxAmount > 0 ? Math.ceil(maxAmount / 4 / 100) * 100 * 4 : 100;
  const chartWidth = 640;
  const chartHeight = 210;
  const left = 43;
  const right = 625;
  const top = 14;
  const bottom = 175;
  const points = buckets.map((bucket, index) => ({
    x: buckets.length === 1 ? (left + right) / 2 : left + ((right - left) * index) / (buckets.length - 1),
    y: bottom - (bucket.amount / scale) * (bottom - top),
  }));
  const line = points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`).join(" ");
  const area = `${line} L${points[points.length - 1]?.x ?? right},${bottom} L${points[0]?.x ?? left},${bottom} Z`;
  const hasActivity = buckets.some((bucket) => bucket.amount > 0);
  const ranges: SavingsRange[] = ["1M", "3M", "6M", "1Y"];

  return <section className="dashboard-panel dashboard-chart-panel" aria-labelledby="savings-overview-title">
    <div className="dashboard-panel-heading">
      <div className="dashboard-panel-title"><ChartNoAxesCombined size={21} /><div><h2 id="savings-overview-title">Savings Overview</h2>
        <p>Recorded contributions over time.</p></div></div>
      <div className="chart-range-controls" role="group" aria-label="Savings chart time range">
        {ranges.map((item) => <button key={item} className={range === item ? "range-active" : ""}
          aria-pressed={range === item} onClick={() => onRangeChange(item)}>{item}</button>)}
      </div>
    </div>
    {hasActivity ? <>
      <div className="savings-chart-wrap">
        <div className="chart-axis-caption">GHS</div>
        <svg className="savings-chart" viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img"
          aria-label={`Paid contributions for the last ${range.toLowerCase()}`}>
          <defs><linearGradient id="savings-area-gradient" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#18844a" stopOpacity=".23" /><stop offset="100%" stopColor="#18844a" stopOpacity=".015" />
          </linearGradient></defs>
          {[0, 1, 2, 3, 4].map((step) => {
            const y = top + ((bottom - top) * step) / 4;
            const value = scale - (scale * step) / 4;
            return <g key={step}>
              <line x1={left} y1={y} x2={right} y2={y} className="chart-grid-line" />
              <text x={left - 8} y={y + 4} textAnchor="end" className="chart-axis-label">
                {new Intl.NumberFormat("en-GH", { maximumFractionDigits: 0 }).format(value / 100)}
              </text>
            </g>;
          })}
          <path d={area} className="chart-area" />
          <path d={line} className="chart-line" />
          {points.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r="4.3" className="chart-point">
            <title>{buckets[index].label}: {money(buckets[index].amount)}</title>
          </circle>)}
          {buckets.map((bucket, index) => <text key={index} x={points[index].x} y="199" textAnchor="middle" className="chart-axis-label">
            {bucket.label}
          </text>)}
        </svg>
      </div>
      <div className="chart-total"><span>In this period</span><strong>{money(buckets.reduce((sum, bucket) => sum + bucket.amount, 0))}</strong></div>
    </> : <div className="chart-empty-state"><ChartNoAxesCombined size={26} />
      <p>{contributions.some((item) => item.status === "paid" && item.paidAt)
        ? "No recorded contributions in this period."
        : "Your recorded contributions will appear here."}</p>
    </div>}
  </section>;
}

function UpcomingPayments({ items }: { items: UpcomingItem[] }) {
  return <section className="dashboard-panel dashboard-upcoming-panel" aria-labelledby="upcoming-title">
    <div className="dashboard-panel-heading">
      <div className="dashboard-panel-title"><CalendarDays size={20} /><div><h2 id="upcoming-title">Upcoming Payments</h2>
        <p>Items based on your active circles.</p></div></div>
    </div>
    {items.length > 0 ? <div className="upcoming-list">{items.slice(0, 5).map((item) =>
      <article className="upcoming-item" key={item.id}>
        <span className={`upcoming-marker${item.kind === "Payout" ? " upcoming-marker-payout" : ""}`} aria-hidden="true" />
        <div className="upcoming-item-copy">
          <strong>{item.date ? shortDate(item.date) : item.status}</strong>
          <span>{item.kind} · {item.circleName} · Round {item.round}</span>
          {item.amount !== null && <small>{money(item.amount)}</small>}
        </div>
        <span className={`upcoming-status${item.status === "Due soon" ? " upcoming-status-soon" : ""}`}>{item.status}</span>
      </article>)}</div> : <div className="dashboard-empty-inline">
      <CalendarDays size={22} /><p>No upcoming payment to show. Your circle schedule will appear here.</p>
    </div>}
    <p className="dashboard-estimate-note">Contribution dates are estimates from each circle’s start date and frequency. Payout timing depends on recorded contributions.</p>
  </section>;
}

function RecentActivity({ activity, showAll, onToggle }: {
  activity: DashboardActivity[];
  showAll: boolean;
  onToggle: () => void;
}) {
  const visible = showAll ? activity : activity.slice(0, 4);
  return <section className="dashboard-panel dashboard-activity-panel" id="recent-activity" aria-labelledby="recent-activity-title">
    <div className="dashboard-panel-heading">
      <div className="dashboard-panel-title"><Activity size={20} /><div><h2 id="recent-activity-title">Recent Activity</h2>
        <p>Latest recorded contributions and payouts.</p></div></div>
      {activity.length > 4 && <button className="dashboard-text-button" onClick={onToggle}>
        {showAll ? "Show less" : "View all"} <ArrowRight size={15} />
      </button>}
    </div>
    {visible.length > 0 ? <div className="dashboard-activity-list">{visible.map((item) =>
      <article className="dashboard-activity-row" key={item.id}>
        <span className={`activity-kind-icon activity-kind-${item.kind}`}>
          {item.kind === "contribution" ? <ArrowUpRight size={17} /> : <Trophy size={17} />}
        </span>
        <p>{item.kind === "contribution"
          ? <>{item.memberName === "You" ? "You contributed" : `${item.memberName} contributed`} <strong>{money(item.amount)}</strong> to <strong>{item.circleName}</strong></>
          : <>{item.memberName === "You" ? "Your payout" : `${item.memberName}’s payout`} of <strong>{money(item.amount)}</strong> was recorded in <strong>{item.circleName}</strong></>}
        </p>
        <time dateTime={item.paidAt}>{relativeDate(item.paidAt)}</time>
      </article>)}</div> : <div className="dashboard-empty-inline">
      <Activity size={22} /><p>Contributions and payouts will appear here once they’re recorded.</p>
    </div>}
  </section>;
}

function SummaryCard({ icon, label, value, detail, tint }: { icon: React.ReactNode; label: string; value: string; detail?: string; tint: string }) {
  return <article className="summary-card"><span className={`summary-icon tint-${tint}`}>{icon}</span>
    <div><p>{label}</p><strong>{value}</strong>{detail && <small>{detail}</small>}</div>
  </article>;
}

function EmptyCircles({ hasCircles, onCreate, onJoin }: { hasCircles: boolean; onCreate: () => void; onJoin: () => void }) {
  return <div className="empty-state"><div className="empty-illustration"><Users size={28} /></div>
    <h3>{hasCircles ? "No circles match that search" : "Your first circle starts here"}</h3>
    <p>{hasCircles ? "Try another name, or clear your search." : "Create a group for the people you save with, or join one with an invite code."}</p>
    {!hasCircles && <div className="empty-actions"><button className="button button-primary" onClick={onCreate}><Plus size={17} /> Create a circle</button>
      <button className="button button-quiet" onClick={onJoin}>Join with a code <ArrowRight size={16} /></button></div>}
  </div>;
}

function CirclePage({ circleId, currentUserId, notify }: {
  circleId: string;
  currentUserId: string;
  notify: (message: string, kind?: Notice["kind"]) => void;
}) {
  const [circle, setCircle] = useState<Circle | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<CircleTab>("overview");
  const [round, setRound] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [dialog, setDialog] = useState<"edit" | "invite" | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      api.getCircle(circleId),
      api.listMembers(circleId),
      api.listContributions(circleId),
      api.listPayouts(circleId),
    ]).then(([circleResult, memberResult, contributionResult, payoutResult]) => {
      if (!active) return;
      setCircle(circleResult.circle);
      setMembers(memberResult.members);
      setContributions(contributionResult.contributions);
      setPayouts(payoutResult.payouts);
      if (round === 1 && circleResult.circle.currentRound) setRound(circleResult.circle.currentRound);
    }).catch((cause: unknown) => {
      if (active) setError(errorText(cause));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [circleId, reloadKey]);

  const refresh = () => setReloadKey((value) => value + 1);
  const isAdmin = circle?.role === "admin";
  const active = circle?.status === "active";
  const recipient = circle?.nextRecipient;
  const memberById = useMemo(() => new Map(members.map((member) => [member.id, member])), [members]);
  const paidCount = contributions.filter((item) =>
    item.round === circle?.currentRound && item.status === "paid").length;
  const roundAmount = (circle?.amount ?? 0) * members.length;

  async function updateCircle(input: CircleInput) {
    setSaving(true);
    try {
      await api.updateCircle(circleId, input);
      notify("Circle details updated.");
      setDialog(null);
      refresh();
    } catch (cause) {
      notify(errorText(cause), "error");
    } finally {
      setSaving(false);
    }
  }

  async function recordPayout() {
    if (!circle?.currentRound) return;
    const recipientName = recipient?.name ?? "the next member";
    if (!window.confirm(`Record the payout for round ${circle.currentRound} to ${recipientName}?`)) return;
    setSaving(true);
    try {
      await api.recordPayout(circleId, { round: circle.currentRound });
      notify("Payout recorded.");
      refresh();
    } catch (cause) {
      notify(errorText(cause), "error");
    } finally {
      setSaving(false);
    }
  }

  async function archiveCircle() {
    if (!window.confirm(`Archive “${circle?.name}”? This cannot be undone.`)) return;
    setSaving(true);
    try {
      await api.archiveCircle(circleId);
      notify("Circle archived.");
      refresh();
    } catch (cause) {
      notify(errorText(cause), "error");
    } finally {
      setSaving(false);
    }
  }

  async function deleteCircle() {
    if (!window.confirm(`Permanently delete “${circle?.name}”? This cannot be undone.`)) return;
    setSaving(true);
    try {
      await api.deleteCircle(circleId);
      notify("Circle deleted.");
      go("dashboard");
    } catch (cause) {
      notify(errorText(cause), "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <section className="page-content"><LoadingScreen label="Loading circle" /></section>;
  if (error || !circle) return <section className="page-content"><ErrorPanel message={error || "This circle could not be found."} onRetry={refresh} /></section>;

  return <section className="page-content">
    <a className="back-link" href="#/circles"><ArrowLeft size={16} /> All circles</a>
    <div className="circle-photo-banner"><img src="/images/circle-meeting.jpg" alt="Community members meeting together" /></div>
    <div className="circle-heading">
      <div className="circle-heading-title"><div className="circle-heading-avatar">{circle.name.slice(0, 1).toUpperCase()}</div>
        <div><div className="circle-title-line"><h1>{circle.name}</h1><span className={`status-pill status-${circle.status}`}>{circle.status}</span>
          <span className="admin-pill">{isAdmin ? "Circle admin" : "Member"}</span></div>
          <p>{money(circle.amount)} per member · {frequencyLabel(circle.frequency)} · Started {prettyDate(circle.startDate)}</p></div>
      </div>
      <div className="circle-heading-actions">
        {isAdmin && active && <button className="button button-outline" onClick={() => go(`circle/${encodeURIComponent(circleId)}/invite`)}><Copy size={16} /> Invite members</button>}
        {isAdmin && active && <button className="button button-outline" onClick={() => setDialog("edit")}><Settings size={16} /> Manage</button>}
      </div>
    </div>

    <div className="circle-tabs" role="tablist" aria-label="Circle sections">
      {(["overview", "contributions", "payouts", "members"] as CircleTab[]).map((item) =>
        <button key={item} role="tab" aria-selected={tab === item} className={tab === item ? "tab-active" : ""}
          onClick={() => setTab(item)}>{item === "overview" ? "Overview" : item[0].toUpperCase() + item.slice(1)}
          {item === "members" && <span className="tab-count">{members.length}</span>}</button>)}
    </div>

    {tab === "overview" && <div className="circle-overview">
      <div className="overview-primary">
        <article className="feature-card">
          <div className="feature-eyebrow"><span className="live-dot" />{active ? "CURRENT ROUND" : circle.status.toUpperCase()}</div>
          <div className="feature-main"><div><h2>{active ? `Round ${circle.currentRound ?? circle.payoutCount + 1}` : circle.status === "completed" ? "Every turn, taken." : "Taking a pause."}</h2>
            <p>{active ? `of ${circle.memberCount} · ${frequencyLabel(circle.frequency)}` : circle.status === "completed" ? "This circle completed all its payouts." : "This circle has been archived."}</p></div>
            <span className="feature-coin"><CircleDollarSign size={27} /></span></div>
          <div className="feature-progress"><div className="progress-track"><span style={{ width: `${circle.memberCount ? Math.min(100, circle.payoutCount / circle.memberCount * 100) : 0}%` }} /></div>
            <div className="progress-labels"><span>{circle.payoutCount} {circle.payoutCount === 1 ? "payout" : "payouts"} complete</span><span>{circle.memberCount} total turns</span></div></div>
        </article>
        <div className="overview-stats">
          <SummaryCard icon={<Users size={19} />} label="Members" value={String(circle.memberCount)} detail="saving together" tint="green" />
          <SummaryCard icon={<HandCoins size={19} />} label="Payout amount" value={money(roundAmount)} detail="per round, paid directly" tint="peach" />
        </div>
        <article className="panel recent-panel"><div className="panel-heading"><div><h3>Recent payouts</h3><p>Completed turns in this circle.</p></div>
          <button className="text-button" onClick={() => setTab("payouts")}>View all <ArrowRight size={15} /></button></div>
          {payouts.length ? <div className="recent-list">{[...payouts].sort((a, b) => b.round - a.round).slice(0, 3).map((payout) => {
            const member = memberById.get(payout.membershipId);
            return <div className="recent-row" key={payout.id}><Avatar name={member?.name ?? "Member"} small />
              <span className="recent-person"><strong>{member?.name ?? "Circle member"}</strong><small>Round {payout.round} · {prettyDate(payout.paidAt)}</small></span>
              <strong className="recent-amount">{money(payout.amount)}</strong></div>;
          })}</div> : <p className="panel-empty">Payouts will show here once the first turn is complete.</p>}
        </article>
      </div>
      <aside className="overview-side">
        <article className="next-turn-card"><div className="next-turn-label"><span><ArrowUpRight size={17} /></span> NEXT IN LINE</div>
          {active && recipient ? <><div className="recipient"><Avatar name={recipient.name} /><div><strong>{recipient.name}</strong><small>Position {recipient.payoutPosition}</small></div></div>
            <div className="turn-amount"><span>Expected payout</span><strong>{money(roundAmount)}</strong></div>
            {isAdmin && <button className="button button-primary button-full" disabled={saving || paidCount < members.length}
              onClick={() => void recordPayout()}>{saving ? "Recording…" : "Record payout"} <ArrowRight size={16} /></button>}
            {isAdmin && paidCount < members.length && <small className="helper-text">Record all {members.length} contributions for round {circle.currentRound ?? circle.payoutCount + 1} first.</small>}
          </> : <div className="next-empty"><p>{circle.status === "completed" ? "All members have received their turn." : "No payout is currently due."}</p></div>}
        </article>
        {isAdmin && active && circle.inviteCode && <article className="invite-card"><div className="invite-icon"><Users size={18} /></div>
          <div><strong>Grow your circle</strong><p>Share the invite code with someone you save with.</p></div>
          <button className="button button-outline button-full" onClick={() => setDialog("invite")}><Copy size={16} /> Show invite code</button></article>}
        <article className="small-note"><ShieldCheck size={18} /><p><strong>Just keeping track.</strong> Hosted contributions may settle to the configured Paystack merchant; member payouts are arranged manually.</p></article>
      </aside>
    </div>}

    {tab === "contributions" && <ContributionsTab circle={circle} members={members} currentUserId={currentUserId}
      records={contributions.filter((record) => record.round === round)} round={round}
      onRoundChange={setRound} isAdmin={Boolean(isAdmin && active)} saving={saving} onChanged={refresh} notify={notify} />}
    {tab === "payouts" && <PayoutsTab payouts={payouts} members={members} />}
    {tab === "members" && <MembersTab circle={circle} members={members}
      isAdmin={Boolean(isAdmin && active && circle.payoutCount === 0)}
      onChanged={refresh} notify={notify} />}

    {dialog === "edit" && <CircleDialog title="Manage circle" description="Update the circle details or manage its lifecycle."
      onClose={() => setDialog(null)}><div className="manage-dialog">
        <CircleForm initial={circle} saving={saving} submitLabel="Save changes" onSubmit={(input) => void updateCircle(input)} />
        {isAdmin && <div className="danger-zone"><p>Circle actions</p>
          {circle.status !== "archived" && <button className="button button-outline danger-button" disabled={saving} onClick={() => void archiveCircle()}>Archive circle</button>}
          <button className="button button-outline danger-button" disabled={saving} onClick={() => void deleteCircle()}>Delete circle</button>
        </div>}
      </div></CircleDialog>}
    {dialog === "invite" && <CircleDialog title="Invite to your circle" description="Share this code with people you’d like to save with." onClose={() => setDialog(null)}>
      <InviteCode code={circle.inviteCode ?? ""} /></CircleDialog>}
  </section>;
}

function ContributionsTab({ circle, members, currentUserId, records, round, onRoundChange, isAdmin, saving, onChanged, notify }: {
  circle: Circle; members: Member[]; currentUserId: string; records: Contribution[]; round: number; onRoundChange: (round: number) => void;
  isAdmin: boolean; saving: boolean; onChanged: () => void; notify: (message: string, kind?: Notice["kind"]) => void;
}) {
  const recordByMember = useMemo(() => new Map(records.map((record) => [record.membershipId, record])), [records]);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [paymentEnabled, setPaymentEnabled] = useState(false);
  const paid = records.filter((record) => record.status === "paid").length;
  const roundOptions = Math.max(circle.memberCount, circle.currentRound ?? 1);
  const canShowActions = isAdmin || members.some((member) => member.userId === currentUserId);

  useEffect(() => {
    let active = true;
    api.getPaymentConfig().then(({ enabled }) => {
      if (active) setPaymentEnabled(enabled);
    }).catch(() => {
      if (active) setPaymentEnabled(false);
    });
    return () => { active = false; };
  }, []);

  async function createRecord(member: Member, status: ContributionStatus) {
    setPendingId(member.id);
    try {
      await api.addContribution(circle.id, { membershipId: member.id, round, status });
      notify(status === "paid" ? "Contribution marked as paid." : "Contribution marked as missed.");
      onChanged();
    } catch (cause) {
      notify(errorText(cause), "error");
    } finally {
      setPendingId(null);
    }
  }
  async function updateRecord(record: Contribution, status: ContributionStatus) {
    setPendingId(record.id);
    try {
      await api.updateContribution(record.id, { status });
      notify("Contribution updated.");
      onChanged();
    } catch (cause) {
      notify(errorText(cause), "error");
    } finally {
      setPendingId(null);
    }
  }
  async function removeRecord(record: Contribution) {
    if (!window.confirm("Remove this contribution record?")) return;
    setPendingId(record.id);
    try {
      await api.deleteContribution(record.id);
      notify("Contribution record removed.");
      onChanged();
    } catch (cause) {
      notify(errorText(cause), "error");
    } finally {
      setPendingId(null);
    }
  }

  async function checkout(record: Contribution) {
    setPendingId(record.id);
    try {
      const { authorizationUrl } = await api.startPaymentCheckout(record.id);
      window.location.assign(authorizationUrl);
    } catch (cause) {
      notify(errorText(cause), "error");
      setPendingId(null);
    }
  }

  return <section className="panel data-panel">
    <div className="panel-heading data-heading"><div><h2>Contribution records</h2><p>Track each member’s contribution for this round.</p></div>
      <label className="select-field">Round <select value={round} onChange={(event) => onRoundChange(Number(event.target.value))}>
        {Array.from({ length: Math.max(1, roundOptions) }, (_, index) => <option key={index + 1} value={index + 1}>Round {index + 1}</option>)}
      </select><ChevronDown size={15} /></label>
    </div>
    <div className="record-summary"><span><span className="record-dot record-dot-paid" /> {paid} of {members.length} paid</span>
      <span className="mini-progress"><i style={{ width: `${members.length ? paid / members.length * 100 : 0}%` }} /></span>
      <span>{money(circle.amount)} per member</span></div>
    {members.length ? <div className="table-scroll"><table><thead><tr><th>MEMBER</th><th>POSITION</th><th>AMOUNT</th><th>STATUS</th>{canShowActions && <th className="actions-heading">ACTIONS</th>}</tr></thead>
      <tbody>{members.map((member) => {
        const record = recordByMember.get(member.id);
        return <tr key={member.id}><td><span className="member-cell"><Avatar name={member.name} small /><span>{member.name}{member.isAdmin && <small className="member-admin"> · Admin</small>}</span></span></td>
          <td><span className="position-chip">#{member.payoutPosition}</span></td><td>{money(record?.amount ?? circle.amount)}</td>
          <td>{record ? <StatusBadge status={record.status} /> : <span className="status-badge status-not-recorded">Not recorded</span>}</td>
          {canShowActions && <td className="table-actions">{record
            ? <>{isAdmin && <><label className="sr-only" htmlFor={`status-${record.id}`}>Update {member.name} status</label>
              <select id={`status-${record.id}`} className="compact-select" value={record.status}
                onChange={(event) => void updateRecord(record, event.target.value as ContributionStatus)}
                disabled={saving || pendingId === record.id}>
                <option value="paid">Paid</option><option value="pending">Pending</option><option value="missed">Missed</option>
            </select><button className="button-icon table-delete" title="Remove record" aria-label={`Remove ${member.name}'s contribution`}
              disabled={saving || pendingId === record.id} onClick={() => void removeRecord(record)}><X size={15} /></button></>}
              {member.userId === currentUserId && record.status === "pending" && paymentEnabled &&
                <button className="mini-action mini-action-paid" disabled={pendingId === record.id} onClick={() => void checkout(record)}>
                  {pendingId === record.id ? "Opening…" : "Pay online"}
                </button>}</>
            : isAdmin ? <span className="record-actions"><button className="mini-action mini-action-pending" disabled={saving || pendingId === member.id} onClick={() => void createRecord(member, "pending")}>Add due</button>
              <button className="mini-action mini-action-paid" disabled={saving || pendingId === member.id} onClick={() => void createRecord(member, "paid")}>Mark paid</button>
              <button className="mini-action mini-action-missed" disabled={saving || pendingId === member.id} onClick={() => void createRecord(member, "missed")}>Missed</button></span> : <span>—</span>}</td>}
        </tr>;
      })}</tbody></table></div> : <p className="panel-empty">No members in this circle yet.</p>}
    {!isAdmin && <p className="member-view-note"><ShieldCheck size={16} /> Only circle admins can add or edit contribution records.</p>}
  </section>;
}

function StatusBadge({ status }: { status: ContributionStatus }) {
  const symbols = { paid: <Check size={13} />, pending: <span className="status-symbol">•</span>, missed: <X size={13} /> };
  return <span className={`status-badge status-${status}`}>{symbols[status]}{status[0].toUpperCase() + status.slice(1)}</span>;
}

function PayoutsTab({ payouts, members }: { payouts: Payout[]; members: Member[] }) {
  const sorted = [...payouts].sort((a, b) => a.round - b.round);
  const memberById = new Map(members.map((member) => [member.id, member]));
  return <section className="panel data-panel"><div className="panel-heading"><div><h2>Payout history</h2><p>A record of completed turns and who received them.</p></div>
    <span className="count-chip">{payouts.length} {payouts.length === 1 ? "payout" : "payouts"}</span></div>
    {sorted.length ? <div className="payout-list">{sorted.map((payout) => {
      const member = memberById.get(payout.membershipId);
      return <div className="payout-row" key={payout.id}><span className="payout-round">#{payout.round}</span>
        <Avatar name={member?.name ?? "Member"} /><span className="payout-person"><strong>{member?.name ?? "Circle member"}</strong><small>Paid {prettyDate(payout.paidAt)}</small></span>
        <span className="payout-amount">{money(payout.amount)}</span><Check className="payout-check" size={17} /></div>;
    })}</div> : <div className="empty-inline"><div className="empty-illustration"><HandCoins size={25} /></div>
      <h3>No payouts yet</h3><p>When an admin records a completed payout, it’ll appear here.</p></div>}
  </section>;
}

function MembersTab({ circle, members, isAdmin, onChanged, notify }: {
  circle: Circle; members: Member[]; isAdmin: boolean; onChanged: () => void;
  notify: (message: string, kind?: Notice["kind"]) => void;
}) {
  async function changePosition(memberId: string, position: number) {
    try {
      await api.setPayoutPosition(memberId, position);
      notify("Payout order updated.");
      onChanged();
    } catch (cause) {
      notify(errorText(cause), "error");
      onChanged();
    }
  }
  async function remove(member: Member) {
    if (!window.confirm(`Remove ${member.name} from this circle?`)) return;
    try {
      await api.removeMember(member.id);
      notify(`${member.name} has been removed.`);
      onChanged();
    } catch (cause) {
      notify(errorText(cause), "error");
    }
  }
  return <section className="panel data-panel"><div className="panel-heading"><div><h2>Circle members</h2><p>Everyone saving together, in payout order.</p></div>
    <span className="count-chip">{members.length} members</span></div>
    {members.length ? <div className="members-list">{members.map((member) => <div className="member-row" key={member.id}>
      <span className="member-position">#{member.payoutPosition}</span><Avatar name={member.name} />
      <span className="payout-person"><strong>{member.name}{member.isAdmin && <span className="admin-pill">Admin</span>}</strong>
        <small>{member.payoutPosition === circle.currentRound ? "Next payout" : `Payout position ${member.payoutPosition}`}</small></span>
      {isAdmin && <div className="member-controls"><label className="sr-only" htmlFor={`position-${member.id}`}>Payout position for {member.name}</label>
        <select id={`position-${member.id}`} value={member.payoutPosition} onChange={(event) => void changePosition(member.id, Number(event.target.value))}>
          {members.map((_, index) => <option key={index + 1} value={index + 1}>Position {index + 1}</option>)}
        </select>
        {!member.isAdmin && <button className="button-icon table-delete" title={`Remove ${member.name}`} aria-label={`Remove ${member.name}`} onClick={() => void remove(member)}><X size={17} /></button>}
      </div>}
    </div>)}</div> : <p className="panel-empty">No members in this circle yet.</p>}
    {!isAdmin && <p className="member-view-note"><ShieldCheck size={16} /> Only the circle admin can manage members and payout order.</p>}
  </section>;
}

async function resizeAvatarImage(file: File) {
  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!allowedTypes.includes(file.type)) throw new Error("Choose a JPEG, PNG or WebP image.");
  if (file.size > 10 * 1024 * 1024) throw new Error("Choose an image smaller than 10 MB.");

  const imageUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("This image could not be opened."));
      image.src = imageUrl;
    });
    const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not prepare this image.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const optimized = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Your browser could not prepare this image.")),
        "image/jpeg", 0.84);
    });
    if (optimized.size > 1024 * 1024) throw new Error("The optimized image is still too large. Choose a smaller picture.");
    return optimized;
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

function ProfilePage({ user, onUpdated, onSignOut, notify }: {
  user: User;
  onUpdated: (user: User) => void;
  onSignOut: () => void;
  notify: (message: string, kind?: Notice["kind"]) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [profileError, setProfileError] = useState("");
  const [avatarError, setAvatarError] = useState("");
  const avatarInputRef = useRef<HTMLInputElement>(null);

  async function uploadAvatar(file: File) {
    setAvatarSaving(true);
    setAvatarError("");
    try {
      const image = await resizeAvatarImage(file);
      const result = await api.uploadAvatar(image);
      onUpdated(result.user);
      notify("Your profile photo was updated.");
    } catch (cause) {
      setAvatarError(cause instanceof Error ? cause.message : errorText(cause));
    } finally {
      setAvatarSaving(false);
    }
  }

  async function removeAvatar() {
    setAvatarSaving(true);
    setAvatarError("");
    try {
      const result = await api.deleteAvatar();
      onUpdated(result.user);
      notify("Your profile photo was removed.");
    } catch (cause) {
      setAvatarError(errorText(cause));
    } finally {
      setAvatarSaving(false);
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    if (password && !currentPassword) {
      setProfileError("Enter your current password to set a new password.");
      return;
    }
    setSaving(true);
    setProfileError("");
    try {
      const body: { name?: string; email?: string; password?: string; currentPassword?: string } = {};
      if (name !== user.name) body.name = name;
      if (email !== user.email) body.email = email;
      if (password) {
        body.password = password;
        body.currentPassword = currentPassword;
      } else if (email !== user.email) {
        body.currentPassword = currentPassword;
      }
      if (!Object.keys(body).length) {
        notify("No changes to save.", "error");
        return;
      }
      const result = await api.updateMe(body);
      if (result.token) sessionStorage.setItem("susucircle-token", result.token);
      onUpdated(result.user);
      setPassword("");
      setCurrentPassword("");
      notify("Your account details are up to date.");
    } catch (cause) {
      setProfileError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }
  return <section className="page-content profile-page">
    <div className="page-heading"><p className="eyebrow">YOUR ACCOUNT</p><h1>Account settings</h1>
      <p className="page-subtitle">Keep your personal details current.</p></div>
    <div className="profile-layout"><div className="profile-intro">
      <Avatar name={user.name} imageUrl={user.avatarUrl} />
      <div className="profile-intro-details"><strong>{user.name}</strong><p>{user.email}</p></div>
      <input ref={avatarInputRef} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp"
        aria-label="Choose profile photo" onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void uploadAvatar(file);
        }} />
      <div className="profile-photo-actions">
        <button className="button button-outline" disabled={avatarSaving} onClick={() => avatarInputRef.current?.click()}>
          <ImagePlus size={16} /> {avatarSaving ? "Uploading…" : "Upload photo"}
        </button>
        {user.avatarUrl && <button className="button button-quiet" disabled={avatarSaving} onClick={() => void removeAvatar()}>
          <Trash2 size={15} /> Remove
        </button>}
      </div>
      <small className="profile-photo-hint">JPEG, PNG or WebP. Images are resized before upload.</small>
      <div className="profile-account-id"><small>Account ID</small><code>{user.id}</code>
        <span>Use this ID for private platform-admin provisioning; do not post it publicly.</span></div>
      {avatarError && <p className="form-error profile-avatar-error" role="alert">{avatarError}</p>}
    </div>
      <form className="panel profile-form" onSubmit={(event) => void submit(event)}>
        <div className="panel-heading"><div><h2>Personal details</h2><p>Update the name and email on your account.</p></div></div>
        {profileError && <p className="form-error" role="alert">{profileError}</p>}
        <label className="form-label">Full name<input name="name" defaultValue={user.name} required minLength={2} maxLength={80} autoComplete="name" /></label>
        <label className="form-label">Email address<input name="email" type="email" defaultValue={user.email} required autoComplete="email" /></label>
        <div className="form-divider" /><div className="panel-heading password-heading"><div><h2>Change password</h2><p>Leave blank to keep your current password.</p></div></div>
        <PasswordField label="Current password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" />
        <PasswordField label="New password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} maxLength={72} autoComplete="new-password" placeholder="At least 8 characters" />
        <div className="form-actions"><button className="button button-primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button></div>
      </form>
    </div>
    <section className="panel profile-session-actions" aria-label="Session actions">
      <div><strong>Sign out</strong><p>Sign out here and invalidate your active sessions.</p></div>
      <button type="button" className="button button-outline" onClick={onSignOut}><LogOut size={16} /> Sign out</button>
    </section>
  </section>;
}

function WelcomePage() {
  return <main className="welcome-page">
    <header className="welcome-header"><Logo href="#/" /><span>Save Together. Grow Together.</span>
      <a href="#/help" className="welcome-help-link">Help Centre</a><a href="#/login" className="welcome-signin">Sign in</a></header>
    <section className="welcome-hero">
      <div className="welcome-copy">
        <p className="eyebrow">THE SUSU WAY</p>
        <h1>Save together.<br />Grow together.</h1>
        <p>A shared, simple record for the people you save with. Take turns, stay in sync, grow together.</p>
        <div className="welcome-actions"><a className="button button-primary" href="#/register">Get started <ArrowRight size={17} /></a>
          <a className="button button-outline" href="#/login">Sign in</a></div>
      </div>
      <figure className="welcome-photo">
        <img src="/images/community-savings.jpg" alt="Friends supporting one another as a group" />
        <figcaption><span className="welcome-photo-mark"><Users size={18} /></span>
          <span><strong>Every contribution brings us closer.</strong><small>Save at your own pace, together.</small></span></figcaption>
      </figure>
    </section>
    <footer className="welcome-footer"><span><ShieldCheck size={17} /> Secure hosted contribution checkout when enabled.</span>
      <span>Payouts are coordinated manually; SusuCircle does not automatically distribute funds.</span>
      <nav className="welcome-footer-links" aria-label="Footer navigation">
        <a href="#/help">Help Centre</a><a href="#/help?section=faqs">FAQs</a>
        <a href="#/privacy-policy">Privacy Policy</a><a href="#/terms-and-conditions">Terms &amp; Conditions</a>
      </nav>
    </footer>
  </main>;
}

function ForgotPasswordPage() {
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setLoading(true);
    setError("");
    try {
      await api.requestPasswordReset(String(form.get("email")).trim());
      setSubmitted(true);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }
  return <main className="forgot-page">
    <Logo href="#/" className="brand forgot-brand" />
    <section className="forgot-card">
      <a className="back-link forgot-home-link" href="#/"><ArrowLeft size={16} /> Back to home</a>
      <span className="forgot-icon"><ShieldCheck size={28} /></span>
      <p className="eyebrow">ACCOUNT RECOVERY</p>
      <h1>Reset password</h1>
      <p>Enter the email address on your account. If it exists, we’ll send a one-time reset link.</p>
      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        <label className="form-label">Email address<input name="email" type="email" required autoComplete="email" placeholder="you@example.com" /></label>
        <button className="button button-primary button-full" type="submit" disabled={loading}>
          {loading ? "Sending…" : "Send reset link"} <ArrowRight size={16} />
        </button>
      </form>
      {submitted && <p className="form-success forgot-unavailable" role="status">
        If an account exists for that email, password recovery instructions have been sent.
      </p>}
      {error && <p className="form-error forgot-unavailable" role="alert">{error}</p>}
      <a className="forgot-back" href="#/login"><ArrowLeft size={15} /> Back to sign in</a>
    </section>
  </main>;
}

function ResetPasswordPage({ token }: { token: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    if (password !== String(form.get("confirmPassword"))) {
      setError("The passwords do not match.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await api.confirmPasswordReset(token, password);
      setSuccess(true);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }

  return <main className="forgot-page">
    <Logo href="#/" className="brand forgot-brand" />
    <section className="forgot-card">
      <a className="back-link forgot-home-link" href="#/"><ArrowLeft size={16} /> Back to home</a>
      <span className="forgot-icon"><ShieldCheck size={28} /></span>
      <p className="eyebrow">ACCOUNT RECOVERY</p>
      <h1>Choose a new password</h1>
      {success ? <><p className="form-success" role="status">Your password has been updated. Sign in with your new password.</p>
        <a className="button button-primary button-full" href="#/login">Back to sign in <ArrowRight size={16} /></a></>
        : !token ? <p className="form-error" role="alert">This reset link is incomplete. Request a new one to continue.</p>
          : <form className="auth-form" onSubmit={(event) => void submit(event)}>
            <PasswordField label="New password" name="password" minLength={8} required autoComplete="new-password" />
            <PasswordField label="Confirm new password" name="confirmPassword" minLength={8} required autoComplete="new-password" />
            <button className="button button-primary button-full" type="submit" disabled={loading}>
              {loading ? "Updating…" : "Update password"} <ArrowRight size={16} />
            </button>
          </form>}
      {error && <p className="form-error forgot-unavailable" role="alert">{error}</p>}
      <a className="forgot-back" href="#/forgot-password"><ArrowLeft size={15} /> Request another link</a>
    </section>
  </main>;
}

type PasswordFieldProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string };

function PasswordField({ label, ...inputProps }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const inputId = useId();
  return <div className="form-label">
    <label htmlFor={inputId}>{label}</label>
    <span className="password-input-wrap">
      <input {...inputProps} id={inputId} type={visible ? "text" : "password"} />
      <button className="password-visibility-toggle" type="button" aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
        aria-pressed={visible} onClick={() => setVisible((current) => !current)}>
        {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
      </button>
    </span>
  </div>;
}

function AuthPage({ initialMode, onSignedIn, notify }: {
  initialMode: "login" | "register";
  onSignedIn: (token: string, user: User) => void;
  notify: (message: string, kind?: Notice["kind"]) => void;
}) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setLoading(true);
    setError("");
    try {
      const response = mode === "login"
        ? await api.login({ email: String(form.get("email")).trim(), password: String(form.get("password")) })
        : await api.register({
          name: String(form.get("name")).trim(),
          email: String(form.get("email")).trim(),
          password: String(form.get("password")),
        });
      await onSignedIn(response.token, response.user);
      notify(mode === "login" ? "Welcome back." : "Your account is ready.");
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }
  return <main className="auth-page">
    <section className="auth-brand-panel"><div className="auth-brand-top"><Logo href="#/" /><span className="auth-tagline">A little goes a long way.</span></div>
      <div className="auth-art"><span className="orbit orbit-one" /><span className="orbit orbit-two" />
        <div className="art-center"><HandCoins size={47} strokeWidth={1.4} /></div>
        <span className="art-person person-one"><Users size={17} /></span><span className="art-person person-two"><CircleDollarSign size={17} /></span>
        <span className="art-person person-three"><Check size={17} /></span>
      </div>
      <div className="auth-brand-copy"><p className="eyebrow">GOOD THINGS GROW TOGETHER</p><h1>Every contribution<br />brings us closer.</h1>
        <p>A shared, simple record for the people you save with. Take turns, stay in sync, grow together.</p></div>
      <div className="auth-quote"><span>“</span><p>When we lift each other, we all rise.</p><small>THE SUSU WAY</small></div>
    </section>
    <section className="auth-form-side"><div className="auth-form-wrap">
      <div className="auth-mobile-brand"><Logo href="#/" /></div>
      <a className="back-link auth-home-link" href="#/"><ArrowLeft size={16} /> Back to home</a>
      <div className="auth-heading"><p className="eyebrow">{mode === "login" ? "WELCOME BACK" : "START YOUR CIRCLE"}</p>
        <h2>{mode === "login" ? "Good to see you." : "Let’s get started."}</h2>
        <p>{mode === "login" ? "Sign in to pick up where you left off." : "Create your account and save better, together."}</p></div>
      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        {mode === "register" && <label className="form-label">Your name<input name="name" type="text" required minLength={2} maxLength={80} autoComplete="name" placeholder="e.g. Ama Mensah" /></label>}
        <label className="form-label">Email address<input name="email" type="email" required autoComplete="email" placeholder="you@example.com" /></label>
        <PasswordField label="Password" name="password" required minLength={8} maxLength={72}
          autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "login" ? "Your password" : "At least 8 characters"} />
        {mode === "login" && <a className="auth-forgot-link" href="#/forgot-password">Forgot password?</a>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-primary button-full auth-submit" type="submit" disabled={loading}>
          {loading ? "One moment…" : mode === "login" ? "Sign in" : "Create account"} <ArrowRight size={17} />
        </button>
      </form>
      <p className="auth-switch">{mode === "login" ? "New to SusuCircle?" : "Already have an account?"}
        <button onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>
          {mode === "login" ? "Create an account" : "Sign in"}
        </button>
      </p>
      <p className="auth-security"><ShieldCheck size={15} /> Your account is private and secure.</p>
    </div><footer className="auth-footer">SusuCircle records circle activity. Hosted contribution checkout may be processed by Paystack; payouts remain manual.</footer></section>
  </main>;
}

function CircleForm({ initial, saving, submitLabel, onCancel, onSubmit }: {
  initial?: Circle; saving: boolean; submitLabel: string; onCancel?: () => void; onSubmit: (input: CircleInput) => void;
}) {
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const cedis = Number(data.get("amount"));
    if (!Number.isFinite(cedis) || cedis <= 0) return;
    onSubmit({
      name: String(data.get("name")).trim(),
      amount: Math.round(cedis * 100),
      frequency: String(data.get("frequency")) as Frequency,
      startDate: String(data.get("startDate")),
    });
  }
  return <form className="dialog-form" onSubmit={(event) => void submit(event)}>
    <label className="form-label">Circle name<input name="name" defaultValue={initial?.name} required minLength={2} maxLength={100} placeholder="e.g. The Sunday Savers" /></label>
    <label className="form-label">Contribution per member<div className="input-prefix"><span>GH₵</span><input name="amount" type="number" defaultValue={initial ? initial.amount / 100 : ""} required min="0.01" max="1000000" step="0.01" placeholder="50.00" /></div></label>
    <div className="form-row"><label className="form-label">How often<select name="frequency" defaultValue={initial?.frequency ?? "monthly"} required>
      <option value="weekly">Every week</option><option value="biweekly">Every 2 weeks</option><option value="monthly">Every month</option>
    </select></label>
      <label className="form-label">First round<input name="startDate" type="date" defaultValue={initial?.startDate.slice(0, 10) ?? new Date().toISOString().slice(0, 10)} required /></label></div>
    <p className="form-hint">SusuCircle keeps a record. Members arrange payments with one another directly.</p>
    <div className="dialog-actions"><button className="button button-outline" type="button" onClick={() => onCancel ? onCancel() : document.querySelector<HTMLButtonElement>(".dialog-close")?.click()}>Cancel</button>
      <button className="button button-primary" type="submit" disabled={saving}>{saving ? "Saving…" : submitLabel}</button></div>
  </form>;
}

function JoinForm({ saving, onCancel, onSubmit }: { saving: boolean; onCancel?: () => void; onSubmit: (code: string) => void }) {
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSubmit(String(form.get("inviteCode")).trim());
  }
  return <form className="dialog-form" onSubmit={(event) => void submit(event)}>
    <label className="form-label">Invite code<input name="inviteCode" required autoCapitalize="characters" maxLength={32} placeholder="Enter your circle code" /></label>
    <p className="form-hint">Ask your circle admin for the invite code. Make sure to enter it exactly as shared.</p>
    <div className="dialog-actions"><button className="button button-outline" type="button" onClick={() => onCancel ? onCancel() : document.querySelector<HTMLButtonElement>(".dialog-close")?.click()}>Cancel</button>
      <button className="button button-primary" type="submit" disabled={saving}>{saving ? "Joining…" : "Join circle"} <ArrowRight size={16} /></button></div>
  </form>;
}

function InviteCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt("Copy this invite code:", code);
    }
  }
  return <div className="invite-code-wrap"><div className="invite-code">{code || "Invite code unavailable"}</div>
    <p>Anyone with this code can join this circle. Only share it with people you trust.</p>
    <button className="button button-primary button-full" onClick={() => void copy()} disabled={!code}>
      {copied ? <Check size={17} /> : <Copy size={17} />}{copied ? "Copied" : "Copy invite code"}
    </button></div>;
}

function CircleDialog({ title, description, children, onClose, wide = false }: {
  title: string; description: string; children: React.ReactNode; onClose: () => void; wide?: boolean;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusableSelector = "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])";
    const getFocusable = () => Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector))
      .filter((element) => element.getClientRects().length > 0);
    const focusable = getFocusable();
    (focusable[0] ?? dialog).focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const currentFocusable = getFocusable();
      const first = currentFocusable[0];
      const last = currentFocusable[currentFocusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        dialog.focus();
      } else if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={dialogRef} className={`dialog${wide ? " dialog-wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby="dialog-title"
      aria-describedby="dialog-description" tabIndex={-1}>
      <button className="button-icon dialog-close" aria-label="Close dialog" onClick={onClose}><X size={19} /></button>
      <span className="dialog-icon"><Users size={20} /></span><h2 id="dialog-title">{title}</h2>
      <p className="dialog-description" id="dialog-description">{description}</p>
      {children}
    </section>
  </div>;
}

function ErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div className="error-panel" role="alert"><div className="empty-illustration"><CircleHelp size={25} /></div>
    <h3>Something got in the way</h3><p>{message}</p><button className="button button-outline" onClick={onRetry}>Try again</button>
  </div>;
}

const hotData = import.meta.hot?.data as { root?: Root } | undefined;
const root = hotData?.root ?? createRoot(document.getElementById("root")!);
if (import.meta.hot) import.meta.hot.data.root = root;
root.render(<StrictMode><App /></StrictMode>);
