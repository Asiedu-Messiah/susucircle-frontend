export type Frequency = "weekly" | "biweekly" | "monthly";
export type ContributionStatus = "paid" | "pending" | "missed";

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  isPlatformAdmin: boolean;
}

export interface PlatformOverview {
  metrics: {
    users: number;
    suspendedUsers: number;
    circles: number;
    activeCircles: number;
    completedCircles: number;
    archivedCircles: number;
    contributions: number;
    paidContributions: number;
    contributionAmount: number;
    payouts: number;
    payoutAmount: number;
    payments: number;
    initializingPayments: number;
    pendingPayments: number;
    succeededPayments: number;
    failedPayments: number;
    succeededPaymentAmount: number;
  };
  recentActivity: {
    id: string;
    kind: "contribution" | "payout";
    circleName: string;
    memberName: string;
    round: number;
    amount: number;
    status: string;
    createdAt: string;
  }[];
}

export interface PlatformUser {
  id: string;
  name: string;
  email: string;
  status: "active" | "suspended";
  createdAt: string;
  isPlatformAdmin: boolean;
}

export interface PlatformUserDetail {
  user: PlatformUser;
  circles: {
    id: string;
    name: string;
    status: "active" | "completed" | "archived";
    amount: number;
    frequency: Frequency;
    startDate: string;
    adminName: string;
    isAdmin: boolean;
    payoutPosition: number;
    contributions: number;
    paidContributions: number;
    contributionAmount: number;
    payouts: number;
    payoutAmount: number;
  }[];
}

export interface PlatformUserReport {
  range: { from: string | null; to: string | null };
  trendUnit: "day" | "week" | "month";
  metrics: {
    totalUsers: number;
    activeUsers: number;
    suspendedUsers: number;
    platformAdmins: number;
    newUsers: number;
    lastSignInUsers: number;
    circleParticipants: number;
    contributionCount: number;
    paidContributions: number;
    pendingContributions: number;
    missedContributions: number;
    paidContributionAmount: number;
    payoutCount: number;
    payoutAmount: number;
    paymentCount: number;
    initializingPayments: number;
    pendingPayments: number;
    succeededPayments: number;
    failedPayments: number;
    succeededPaymentAmount: number;
    notificationCount: number;
    unreadNotificationCount: number;
  };
  signupTrend: { date: string; count: number }[];
  users: {
    id: string;
    name: string;
    email: string;
    status: "active" | "suspended";
    createdAt: string;
    lastLoginAt: string | null;
    isPlatformAdmin: boolean;
    circlesJoined: number;
    circlesAdministered: number;
    contributions: { paid: number; pending: number; missed: number; paidAmount: number };
    payouts: { count: number; amount: number };
    payments: {
      initializing: number;
      pending: number;
      succeeded: number;
      failed: number;
      succeededAmount: number;
    };
    notifications: { count: number; unread: number };
    lastActivityAt: string | null;
  }[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PlatformCircle {
  id: string;
  name: string;
  amount: number;
  status: "active" | "completed" | "archived";
  adminName: string;
  memberCount: number;
  payoutCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformCircleDetail {
  circle: {
    id: string;
    name: string;
    amount: number;
    frequency: Frequency;
    startDate: string;
    status: "active" | "completed" | "archived";
    adminId: string;
    adminName: string;
    createdAt: string;
    memberCount: number;
    payoutCount: number;
    contributionCount: number;
    contributionsByStatus: Record<string, number>;
    members: {
      id: string;
      name: string;
      userStatus: string;
      payoutPosition: number;
      isAdmin: boolean;
      contributions: number;
      paidContributions: number;
      pendingContributions: number;
      missedContributions: number;
      contributionAmount: number;
      payouts: number;
      payoutAmount: number;
    }[];
  };
}

export interface PlatformPayment {
  id: string;
  reference: string;
  customerName: string;
  customerEmail: string;
  circleName: string;
  round: number | null;
  contributionStatus: ContributionStatus | null;
  amount: number;
  currency: "GHS";
  status: "initializing" | "pending" | "succeeded" | "failed";
  paidAt: string | null;
  createdAt: string;
}

export interface PlatformAuditRecord {
  id: string;
  actorName: string;
  action: "user_suspended" | "user_reactivated" | "circle_archived" | "circle_restored";
  targetType: "user" | "circle";
  targetId: string;
  targetName: string;
  previousStatus: string;
  status: string;
  reason: string;
  createdAt: string;
}

export interface Member {
  id: string;
  userId: string;
  name: string;
  payoutPosition: number;
  isAdmin: boolean;
}

export interface Circle {
  id: string;
  name: string;
  amount: number;
  frequency: Frequency;
  startDate: string;
  scheduledDueDates: { round: number; dueAt: string }[];
  status: "active" | "completed" | "archived";
  adminId: string;
  role: "admin" | "member";
  inviteCode: string | null;
  memberCount: number;
  payoutCount: number;
  currentRound: number | null;
  nextRecipient: Member | null;
}

export interface InboxNotification {
  id: string;
  type: "contribution_paid" | "payout_recorded" | "contribution_due";
  title: string;
  message: string;
  circleId: string;
  round: number;
  readAt: string | null;
  createdAt: string;
}

export interface Contribution {
  id: string;
  circleId: string;
  membershipId: string;
  round: number;
  amount: number;
  status: ContributionStatus;
  paidAt: string | null;
}

export interface Payout {
  id: string;
  circleId: string;
  membershipId: string;
  round: number;
  amount: number;
  paidAt: string;
}

export interface CircleInput {
  name: string;
  amount: number;
  frequency: Frequency;
  startDate: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: { field: string; message: string }[],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function createApi(baseUrl: string) {
  const root = baseUrl.replace(/\/$/, "");

  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = sessionStorage.getItem("susucircle-token");
    const headers: Record<string, string> = {};
    const isBlob = typeof Blob !== "undefined" && body instanceof Blob;
    if (body !== undefined) headers["Content-Type"] = isBlob ? body.type : "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;

    let response: Response;
    try {
      response = await fetch(root + path, {
        method,
        headers,
        body: body === undefined ? undefined : isBlob ? body : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, "NETWORK_ERROR", "Could not connect. Check your connection and try again.");
    }

    if (response.status === 204) return undefined as T;
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = data && typeof data === "object" && "error" in data
        ? (data as { error?: { code?: string; message?: string; details?: { field: string; message: string }[] } }).error
        : undefined;
      if (response.status === 401 && token) {
        sessionStorage.removeItem("susucircle-token");
        window.dispatchEvent(new Event("susucircle:signed-out"));
      }
      throw new ApiError(
        response.status,
        error?.code ?? "UNKNOWN",
        error?.message ?? "The request could not be completed.",
        error?.details,
      );
    }
    return data as T;
  }

  async function download(path: string, fallbackName: string): Promise<void> {
    const token = sessionStorage.getItem("susucircle-token");
    let response: Response;
    try {
      response = await fetch(root + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    } catch {
      throw new ApiError(0, "NETWORK_ERROR", "Could not connect. Check your connection and try again.");
    }

    if (!response.ok) {
      const data: unknown = await response.json().catch(() => null);
      const error = data && typeof data === "object" && "error" in data
        ? (data as { error?: { code?: string; message?: string; details?: { field: string; message: string }[] } }).error
        : undefined;
      if (response.status === 401 && token) {
        sessionStorage.removeItem("susucircle-token");
        window.dispatchEvent(new Event("susucircle:signed-out"));
      }
      throw new ApiError(response.status, error?.code ?? "UNKNOWN", error?.message ?? "The download could not be completed.", error?.details);
    }

    const blob = await response.blob();
    const filename = response.headers.get("content-disposition")?.match(/filename="?([^";]+)"?/i)?.[1] ?? fallbackName;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return {
    register: (body: { name: string; email: string; password: string }) =>
      request<{ token: string; user: User }>("POST", "/auth/register", body),
    login: (body: { email: string; password: string }) =>
      request<{ token: string; user: User }>("POST", "/auth/login", body),
    logout: () => request<void>("POST", "/auth/logout"),
    requestPasswordReset: (email: string) =>
      request<{ message: string }>("POST", "/auth/password-reset/request", { email }),
    confirmPasswordReset: (token: string, password: string) =>
      request<{ message: string }>("POST", "/auth/password-reset/confirm", { token, password }),
    getMe: () => request<{ user: User }>("GET", "/users/me"),
    updateMe: (body: { name?: string; email?: string; password?: string; currentPassword?: string }) =>
      request<{ user: User; token?: string }>("PATCH", "/users/me", body),
    uploadAvatar: (image: Blob) => request<{ user: User }>("POST", "/users/me/avatar", image),
    deleteAvatar: () => request<{ user: User }>("DELETE", "/users/me/avatar"),
    getPlatformOverview: () => request<PlatformOverview>("GET", "/platform-admin/overview"),
    listPlatformUsers: (q: string, page: number, status?: "active" | "suspended") => request<{
      users: PlatformUser[]; total: number; page: number; pageSize: number;
    }>("GET", `/platform-admin/users?${new URLSearchParams({ q, page: String(page), ...(status ? { status } : {}) })}`),
    getPlatformUser: (id: string) =>
      request<PlatformUserDetail>("GET", `/platform-admin/users/${encodeURIComponent(id)}`),
    getPlatformUserReport: (filters: {
      q?: string; status?: "active" | "suspended"; from?: string; to?: string; page: number;
    }) => request<PlatformUserReport>(
      "GET", `/platform-admin/users/report?${new URLSearchParams({
        page: String(filters.page),
        ...(filters.q ? { q: filters.q } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.from ? { from: filters.from } : {}),
        ...(filters.to ? { to: filters.to } : {}),
      })}`,
    ),
    downloadPlatformUserReport: (filters: {
      q?: string; status?: "active" | "suspended"; from?: string; to?: string;
    }) => download(
      `/platform-admin/users/report/export?${new URLSearchParams({
        ...(filters.q ? { q: filters.q } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.from ? { from: filters.from } : {}),
        ...(filters.to ? { to: filters.to } : {}),
      })}`,
      "susucircle-user-report.csv",
    ),
    setPlatformUserStatus: (id: string, status: "active" | "suspended", reason: string) =>
      request<{ user: PlatformUser }>("PATCH", `/platform-admin/users/${encodeURIComponent(id)}/status`, { status, reason }),
    listPlatformCircles: (q: string, page: number, status?: "active" | "completed" | "archived") => request<{
      circles: PlatformCircle[]; total: number; page: number; pageSize: number;
    }>("GET", `/platform-admin/circles?${new URLSearchParams({ q, page: String(page), ...(status ? { status } : {}) })}`),
    getPlatformCircle: (id: string) =>
      request<PlatformCircleDetail>("GET", `/platform-admin/circles/${encodeURIComponent(id)}`),
    setPlatformCircleStatus: (id: string, status: "active" | "archived", reason: string) =>
      request<{ circle: Pick<PlatformCircle, "id" | "name" | "status"> }>(
        "PATCH", `/platform-admin/circles/${encodeURIComponent(id)}/status`, { status, reason },
      ),
    listPlatformPayments: (q: string, page: number, status?: PlatformPayment["status"]) => request<{
      payments: PlatformPayment[]; total: number; page: number; pageSize: number;
    }>("GET", `/platform-admin/payments?${new URLSearchParams({ q, page: String(page), ...(status ? { status } : {}) })}`),
    listPlatformAudit: (page: number) => request<{
      records: PlatformAuditRecord[]; total: number; page: number; pageSize: number;
    }>("GET", `/platform-admin/audit?${new URLSearchParams({ page: String(page) })}`),
    listCircles: () => request<{ circles: Circle[] }>("GET", "/circles"),
    createCircle: (body: CircleInput) => request<{ circle: Circle }>("POST", "/circles", body),
    getCircle: (id: string) => request<{ circle: Circle }>("GET", `/circles/${id}`),
    updateCircle: (id: string, body: Partial<CircleInput>) =>
      request<{ circle: Circle }>("PATCH", `/circles/${id}`, body),
    archiveCircle: (id: string) => request<{ circle: Circle }>("PATCH", `/circles/${id}/archive`),
    deleteCircle: (id: string) => request<void>("DELETE", `/circles/${id}`),
    joinCircle: (inviteCode: string) =>
      request<{ circle: Circle }>("POST", "/circles/join", { inviteCode }),
    listMembers: (circleId: string) =>
      request<{ members: Member[] }>("GET", `/circles/${circleId}/members`),
    setPayoutPosition: (memberId: string, payoutPosition: number) =>
      request<{ members: Member[] }>("PATCH", `/memberships/${memberId}`, { payoutPosition }),
    removeMember: (memberId: string) => request<void>("DELETE", `/memberships/${memberId}`),
    listContributions: (circleId: string, round?: number) =>
      request<{ contributions: Contribution[] }>(
        "GET",
        `/circles/${circleId}/contributions${round ? `?round=${round}` : ""}`,
      ),
    addContribution: (
      circleId: string,
      body: { membershipId: string; round: number; status: ContributionStatus; paidAt?: string },
    ) => request<{ contribution: Contribution }>("POST", `/circles/${circleId}/contributions`, body),
    updateContribution: (id: string, body: { status?: ContributionStatus; paidAt?: string }) =>
      request<{ contribution: Contribution }>("PATCH", `/contributions/${id}`, body),
    deleteContribution: (id: string) => request<void>("DELETE", `/contributions/${id}`),
    listPayouts: (circleId: string) =>
      request<{ payouts: Payout[] }>("GET", `/circles/${circleId}/payouts`),
    recordPayout: (circleId: string, body: { round: number; paidAt?: string }) =>
      request<{ payout: Payout }>("POST", `/circles/${circleId}/payouts`, body),
    getNotifications: () =>
      request<{ notifications: InboxNotification[]; unreadCount: number; emailConfigured: boolean }>(
        "GET", "/notifications",
      ),
    markNotificationRead: (id: string) => request<void>("PATCH", `/notifications/${id}/read`),
    markAllNotificationsRead: () => request<void>("PATCH", "/notifications/read-all"),
    submitSupportTicket: (body: { subject: string; message: string }) =>
      request<{ ticketId: string; message: string }>("POST", "/support/tickets", body),
    getPaymentConfig: () =>
      request<{ enabled: boolean; currency: string; payoutsAreManual: boolean }>("GET", "/payments/config"),
    startPaymentCheckout: (contributionId: string) =>
      request<{ authorizationUrl: string; reference: string }>("POST", "/payments/checkout", { contributionId }),
    verifyPayment: (reference: string) =>
      request<{ status: "succeeded" | "failed" | "pending" }>("POST", "/payments/verify", { reference }),
  };
}

export const api = createApi(import.meta.env.VITE_API_URL || "http://localhost:4000/api");
