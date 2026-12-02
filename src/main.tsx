import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity, ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, Bell, BookOpen, CalendarDays,
  ChartNoAxesCombined, Check, ChevronDown, CircleDollarSign, CircleHelp, Coins, Copy, CreditCard,
  HandCoins, Home, ImagePlus, LogOut, Menu, PiggyBank, Plus, Search, Settings, ShieldCheck,
  Trash2, TrendingDown, TrendingUp, Trophy, Users, X,
} from "lucide-react";
import {
  ApiError, api, type Circle, type CircleInput, type Contribution, type ContributionStatus,
  type Frequency, type InboxNotification, type Member, type Payout, type User,
} from "./api";
import "./styles.css";

type Route = {
  page: "welcome" | "login" | "register" | "forgot" | "dashboard" | "circles" | "createCircle"
    | "joinCircle" | "circle" | "addMembers" | "transactions" | "notifications" | "settings"
    | "help" | "paymentMethods" | "profile" | "success" | "error" | "resetPassword" | "paymentReturn";
  id?: string;
  token?: string;
  reference?: string;
};
type Notice = { kind: "success" | "error"; message: string };
type CircleTab = "overview" | "contributions" | "payouts" | "members";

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
  if (parts[0] === "settings") return { page: "settings" };
  if (parts[0] === "help") return { page: "help" };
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

function prettyDate(date: string) {
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? date : new Intl.DateTimeFormat("en-GH", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Accra",
  }).format(parsed);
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
    if (
      !user &&
      !["welcome", "login", "register", "forgot", "resetPassword"].includes(route.page)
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
        {route.page === "settings" && <SettingsPage />}
        {route.page === "help" && <HelpPage />}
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
    settings: "Settings",
    help: "Help & Support",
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
                <small>{circle.memberCount} {circle.memberCount === 1 ? "member" : "members"} · {money(circle.amount)} / {circle.frequency === "biweekly" ? "2 weeks" : circle.frequency}</small>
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
        {circle.role === "admin" ? <InviteCode code={circle.inviteCode ?? ""} />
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

function HelpPage() {
  const [search, setSearch] = useState("");
  const [ticketLoading, setTicketLoading] = useState(false);
  const [ticketId, setTicketId] = useState("");
  const [ticketError, setTicketError] = useState("");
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
  const questions = [
    { title: "How do online payments work?", answer: "When Paystack is configured, members can use hosted checkout for their own pending contributions. Payouts are still arranged and recorded manually. SusuCircle never stores card or mobile-money details." },
    { title: "How do I join a circle?", answer: "Ask a circle admin for an invite code, then choose Join a Circle and enter the code." },
    { title: "How are contribution dates calculated?", answer: "Round due dates are persisted when a circle’s schedule or membership changes and use the Africa/Accra calendar." },
    { title: "How do I add members?", answer: "Circle admins share an invite code. Each person joins the circle from their own account." },
    { title: "How do I change my profile photo?", answer: "Open Account settings and choose Upload photo. The app resizes the selected image before saving it to your account." },
    { title: "How can I reset my password?", answer: "Choose Forgot password on the sign-in screen. A one-time link will be sent if email delivery is configured for this service." },
  ];
  const filtered = questions.filter((item) => `${item.title} ${item.answer}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="page-content screen-page">
    <div className="page-heading"><p className="eyebrow">WE’RE HERE TO HELP</p><h1>Help &amp; Support</h1>
      <p className="page-subtitle">Browse answers about your SusuCircle account.</p></div>
    <section className="panel help-panel">
      <label className="screen-search help-search"><Search size={17} /><span className="sr-only">Search help articles</span>
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search help articles" /></label>
      <div className="help-topic-list">{filtered.map((item) =>
        <details className="help-topic" key={item.title}><summary>{item.title}<ChevronDown size={16} /></summary><p>{item.answer}</p></details>)}
        {filtered.length === 0 && <p className="panel-empty">No help articles match that search.</p>}</div>
      <form className="support-form" onSubmit={(event) => void submitTicket(event)}>
        <div className="support-form-heading"><span><CircleHelp size={22} /></span><div><strong>Still need help?</strong>
          <p>Send a support request. Our team will reply to your account email.</p></div></div>
        <label className="form-label">Subject<input name="subject" required minLength={5} maxLength={120} placeholder="What do you need help with?" /></label>
        <label className="form-label">Message<textarea name="message" required minLength={20} maxLength={4000} rows={5} placeholder="Describe the issue and the steps you took." /></label>
        {ticketError && <p className="form-error" role="alert">{ticketError}</p>}
        {ticketId && <p className="form-success" role="status">Request queued. Ticket reference: {ticketId}</p>}
        <button className="button button-primary" type="submit" disabled={ticketLoading}>
          {ticketLoading ? "Sending…" : "Submit support request"} <ArrowRight size={16} />
        </button>
      </form>
    </section>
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
  const roundDate = scheduledRoundDate(circle, round);

  return <article className="dashboard-circle-card">
    <div className="dashboard-progress-ring" role="progressbar" aria-label={`${circle.name} round ${round} contributions`}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
      style={{ background: `conic-gradient(#18844a ${percent}%, #e6f2e8 ${percent}% 100%)` }}>
      <span>{percent}%</span>
    </div>
    <div className="dashboard-circle-info">
      <div className="dashboard-circle-title"><h3>{circle.name}</h3>
        <span className={`status-pill status-${circle.status}`}>{circle.status}</span></div>
      <p className="dashboard-circle-meta">{memberCount} {memberCount === 1 ? "member" : "members"} <span>·</span>
        {circle.frequency === "biweekly" ? "Every 2 weeks" : `${circle.frequency[0].toUpperCase()}${circle.frequency.slice(1)}`} contributions</p>
      <div className="dashboard-round-heading"><strong>Round progress</strong><span>Round {round} of {memberCount}</span></div>
      <div className="dashboard-round-track" role="presentation"><span style={{ width: `${percent}%` }} /></div>
      <p className="dashboard-round-total"><strong>{money(collected)}</strong> / {money(circle.amount * memberCount)} collected</p>
    </div>
    <div className="dashboard-circle-next">
      <span className="dashboard-circle-trophy"><Trophy size={23} /></span>
      <small>Est. round date</small>
      <strong>{shortDate(roundDate)}</strong>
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
        <div><div className="circle-title-line"><h1>{circle.name}</h1><span className={`status-pill status-${circle.status}`}>{circle.status}</span></div>
          <p>{money(circle.amount)} per member · {circle.frequency === "biweekly" ? "Every 2 weeks" : `Every ${circle.frequency}`} · Started {prettyDate(circle.startDate)}</p></div>
      </div>
      <div className="circle-heading-actions">
        {isAdmin && <button className="button button-outline" onClick={() => go(`circle/${encodeURIComponent(circleId)}/invite`)}><Copy size={16} /> Invite members</button>}
        {isAdmin && <button className="button button-outline" onClick={() => setDialog("edit")}><Settings size={16} /> Manage</button>}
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
            <p>{active ? `of ${circle.memberCount} · ${circle.frequency === "biweekly" ? "Every 2 weeks" : `Every ${circle.frequency}`}` : circle.status === "completed" ? "This circle completed all its payouts." : "This circle has been archived."}</p></div>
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
        {isAdmin && circle.inviteCode && <article className="invite-card"><div className="invite-icon"><Users size={18} /></div>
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
      {avatarError && <p className="form-error profile-avatar-error" role="alert">{avatarError}</p>}
    </div>
      <form className="panel profile-form" onSubmit={(event) => void submit(event)}>
        <div className="panel-heading"><div><h2>Personal details</h2><p>Update the name and email on your account.</p></div></div>
        {profileError && <p className="form-error" role="alert">{profileError}</p>}
        <label className="form-label">Full name<input name="name" defaultValue={user.name} required minLength={2} maxLength={80} autoComplete="name" /></label>
        <label className="form-label">Email address<input name="email" type="email" defaultValue={user.email} required autoComplete="email" /></label>
        <div className="form-divider" /><div className="panel-heading password-heading"><div><h2>Change password</h2><p>Leave blank to keep your current password.</p></div></div>
        <label className="form-label">Current password<input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" /></label>
        <label className="form-label">New password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} maxLength={72} autoComplete="new-password" placeholder="At least 8 characters" /></label>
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
      <a href="#/login" className="welcome-signin">Sign in</a></header>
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
      <span>Payouts are coordinated manually; SusuCircle does not automatically distribute funds.</span></footer>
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
            <label className="form-label">New password<input name="password" type="password" minLength={8} required autoComplete="new-password" /></label>
            <label className="form-label">Confirm new password<input name="confirmPassword" type="password" minLength={8} required autoComplete="new-password" /></label>
            <button className="button button-primary button-full" type="submit" disabled={loading}>
              {loading ? "Updating…" : "Update password"} <ArrowRight size={16} />
            </button>
          </form>}
      {error && <p className="form-error forgot-unavailable" role="alert">{error}</p>}
      <a className="forgot-back" href="#/forgot-password"><ArrowLeft size={15} /> Request another link</a>
    </section>
  </main>;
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
        <label className="form-label">Password<input name="password" type="password" required minLength={8} maxLength={72}
          autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "login" ? "Your password" : "At least 8 characters"} /></label>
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
    <p>Anyone with this code can request to join this circle.</p>
    <button className="button button-primary button-full" onClick={() => void copy()} disabled={!code}>
      {copied ? <Check size={17} /> : <Copy size={17} />}{copied ? "Copied" : "Copy invite code"}
    </button></div>;
}

function CircleDialog({ title, description, children, onClose }: {
  title: string; description: string; children: React.ReactNode; onClose: () => void;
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
    <section ref={dialogRef} className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title"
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

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
