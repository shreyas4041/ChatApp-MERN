import React, { useCallback, useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Navigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  Activity,
  AlertTriangle,
  Ban,
  CheckCircle2,
  ClipboardList,
  Flag,
  LogOut,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  UserCheck,
  Users,
} from "lucide-react";
import {
  banAdminUser,
  fetchAdminAudit,
  fetchAdminEvents,
  fetchAdminOverview,
  fetchAdminReports,
  fetchAdminUsers,
  resolveAdminEvent,
  resolveAdminReport,
  resolveAllAdminEvents,
  restoreAdminUser,
  revokeAdminUserSessions,
  setAdminUserRole,
  suspendAdminUser,
  warnAdminUser,
} from "../redux/actions/adminActions";
import { useTranslation } from "../i18n";
import { getSocket } from "../services/socketService";
import {
  Avatar,
  Button,
  Chip,
  EmptyState,
  Input,
  Modal,
  PageBody,
  PageCard,
  PageHeader,
  Select,
  Spinner,
  Tabs,
  Textarea,
} from "../components/ui";

const StatCard = ({ label, value, tone = "default", sub }) => (
  <div className="rounded-2xl border border-line bg-elevated/60 p-4">
    <p className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</p>
    <p
      className={
        tone === "danger"
          ? "mt-1 text-2xl font-extrabold text-danger"
          : tone === "accent"
            ? "mt-1 text-2xl font-extrabold text-accent"
            : "mt-1 text-2xl font-extrabold text-ink"
      }
    >
      {value ?? 0}
    </p>
    {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
  </div>
);

const AdminPage = () => {
  const currentUser = useSelector((state) => state.auth.user);
  const dispatch = useDispatch();
  const [tab, setTab] = useState("overview");
  const { t } = useTranslation();
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [userQuery, setUserQuery] = useState("");
  const [userStatus, setUserStatus] = useState("");
  const [reports, setReports] = useState([]);
  const [reportStatus, setReportStatus] = useState("open");
  const [events, setEvents] = useState([]);
  const [eventFilter, setEventFilter] = useState({ source: "", resolved: "false" });
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(false);

  // Action modal for warn / suspend / ban / handle report
  const [actionModal, setActionModal] = useState(null);
  const [actionReason, setActionReason] = useState("");
  const [suspendHours, setSuspendHours] = useState("24");
  const [reportAction, setReportAction] = useState("");

  const loadOverview = useCallback(async () => {
    const data = await dispatch(fetchAdminOverview());
    setOverview(data);
  }, [dispatch]);

  const loadUsers = useCallback(async () => {
    const params = new URLSearchParams();
    if (userQuery.trim()) params.set("q", userQuery.trim());
    if (userStatus) params.set("status", userStatus);
    const data = await dispatch(fetchAdminUsers(params));
    setUsers(data.users || []);
  }, [dispatch, userQuery, userStatus]);

  const loadReports = useCallback(async () => {
    const params = new URLSearchParams();
    if (reportStatus) params.set("status", reportStatus);
    const data = await dispatch(fetchAdminReports(params));
    setReports(data || []);
  }, [dispatch, reportStatus]);

  const loadEvents = useCallback(async () => {
    const params = new URLSearchParams();
    if (eventFilter.source) params.set("source", eventFilter.source);
    if (eventFilter.resolved) params.set("resolved", eventFilter.resolved);
    const data = await dispatch(fetchAdminEvents(params));
    setEvents(data || []);
  }, [dispatch, eventFilter]);

  const loadAudit = useCallback(async () => {
    const data = await dispatch(fetchAdminAudit());
    setAuditLogs(data || []);
  }, [dispatch]);

  const refreshActiveTab = useCallback(async () => {
    setLoading(true);
    try {
      await loadOverview();
      if (tab === "users") await loadUsers();
      else if (tab === "reports") await loadReports();
      else if (tab === "events") await loadEvents();
      else if (tab === "audit") await loadAudit();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load admin data.");
    } finally {
      setLoading(false);
    }
  }, [tab, loadOverview, loadUsers, loadReports, loadEvents, loadAudit]);

  useEffect(() => {
    if (currentUser?.role === "admin") refreshActiveTab();
  }, [currentUser?.role, refreshActiveTab]);

  // Live error feed via Socket.IO
  useEffect(() => {
    if (currentUser?.role !== "admin") return undefined;
    try {
      const socket = getSocket();
      const onAdminEvent = (ev) => {
        if (ev.level === "error" || ev.level === "critical") {
          toast.warn(`[${ev.source}] ${ev.type}: ${ev.message}`, { autoClose: 5000 });
        }
        loadOverview().catch(() => { });
        if (tab === "events") loadEvents().catch(() => { });
      };
      socket.on("admin:event", onAdminEvent);
      return () => socket.off("admin:event", onAdminEvent);
    } catch {
      return undefined;
    }
  }, [currentUser?.role, tab, loadOverview, loadEvents]);

  if (currentUser?.role !== "admin") {
    return <Navigate to="/chat" replace />;
  }

  const submitUserAction = async (e) => {
    e.preventDefault();
    if (!actionModal) return;
    try {
      const { kind, user, report, status } = actionModal;
      if (kind === "warn") {
        await dispatch(warnAdminUser(user._id, actionReason));
        toast.success(`Warning sent to @${user.username}`);
      } else if (kind === "suspend") {
        await dispatch(suspendAdminUser(user._id, {
          hours: Number(suspendHours) || 0,
          reason: actionReason,
        }));
        toast.success(`Suspended @${user.username}`);
      } else if (kind === "ban") {
        await dispatch(banAdminUser(user._id, actionReason));
        toast.success(`Banned @${user.username}`);
      } else if (kind === "report") {
        await dispatch(resolveAdminReport(report._id, {
          status,
          resolutionNote: actionReason,
          action: reportAction || undefined,
          warnMessage: reportAction === "warn" ? actionReason || "Violation of community guidelines" : undefined,
          suspendHours: reportAction === "suspend" ? Number(suspendHours) || 24 : undefined,
        }));
        toast.success(`Report marked ${status}`);
      }
      setActionModal(null);
      setActionReason("");
      setReportAction("");
      refreshActiveTab();
    } catch (err) {
      toast.error(err.response?.data?.message || "Action failed.");
    }
  };

  const restoreUser = async (userId) => {
    await dispatch(restoreAdminUser(userId));
    toast.success("Account restored.");
    refreshActiveTab();
  };

  const toggleRole = async (user) => {
    const nextRole = user.role === "admin" ? "user" : "admin";
    await dispatch(setAdminUserRole(user._id, nextRole));
    toast.success(`@${user.username} is now ${nextRole}`);
    refreshActiveTab();
  };

  const revokeSessions = async (user) => {
    const data = await dispatch(revokeAdminUserSessions(user._id));
    toast.info(`Signed out ${data.revokedSessions} session(s).`);
  };

  const resolveEvent = async (eventId, resolved) => {
    await dispatch(resolveAdminEvent(eventId, resolved));
    loadEvents();
    loadOverview();
  };

  const resolveAllEvents = async () => {
    await dispatch(resolveAllAdminEvents());
    toast.success("All open logs marked resolved.");
    loadEvents();
    loadOverview();
  };

  return (
    <PageCard>
      <PageBody>
        <PageHeader
          title={t("admin.title")}
          subtitle={t("admin.subtitle")}
          actions={
            <Button
              variant="outline"
              size="sm"
              startIcon={<RefreshCw size={15} />}
              onClick={refreshActiveTab}
              loading={loading}
            >
              {t("admin.refresh")}
            </Button>
          }
        />

        <Tabs
          className="mb-6"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "overview", label: t("admin.tabOverview") },
            { value: "users", label: t("admin.tabUsers"), count: overview?.users?.total },
            { value: "reports", label: t("admin.tabReports"), count: overview?.reports?.open },
            { value: "events", label: t("admin.tabEvents"), count: overview?.errors?.unresolved },
            { value: "audit", label: t("admin.tabAudit") },
          ]}
        />

        {loading && !overview ? (
          <div className="grid place-items-center py-16">
            <Spinner size={30} />
          </div>
        ) : (
          <>
            {tab === "overview" && overview && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  <StatCard
                    label={t("admin.tabUsers")}
                    value={overview.users.total}
                    sub={`${overview.users.online} online now`}
                    tone="accent"
                  />
                  <StatCard
                    label={t("admin.restricted")}
                    value={overview.users.suspended + overview.users.banned}
                    sub={`${overview.users.suspended} suspended · ${overview.users.banned} banned`}
                  />
                  <StatCard
                    label={t("admin.openReports")}
                    value={overview.reports.open}
                    sub={`${overview.reports.total} total submitted`}
                    tone={overview.reports.open > 0 ? "danger" : "default"}
                  />
                  <StatCard
                    label={t("admin.unresolvedErrors")}
                    value={overview.errors.unresolved}
                    sub="Server, client, socket & WebRTC"
                    tone={overview.errors.unresolved > 0 ? "danger" : "default"}
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <StatCard label={t("admin.conversations")} value={overview.activity.conversations} />
                  <StatCard label={t("admin.totalMessages")} value={overview.activity.messages} />
                  <StatCard label={t("admin.liveMeetings")} value={overview.activity.liveMeetings} />
                </div>
              </div>
            )}

            {tab === "users" && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-3">
                  <div className="min-w-[220px] flex-1">
                    <Input
                      placeholder="Search username, email, name..."
                      startIcon={<Search size={16} />}
                      value={userQuery}
                      onChange={(e) => setUserQuery(e.target.value)}
                    />
                  </div>
                  <Select value={userStatus} onChange={(e) => setUserStatus(e.target.value)}>
                    <option value="">All statuses</option>
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="banned">Banned</option>
                  </Select>
                  <Button variant="soft" onClick={loadUsers}>
                    Filter
                  </Button>
                </div>

                {users.length === 0 ? (
                  <EmptyState icon={Users} title="No matching users" />
                ) : (
                  <div className="divide-y divide-line rounded-2xl border border-line">
                    {users.map((u) => (
                      <div key={u._id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar
                            src={u.avatar}
                            name={u.username}
                            size={42}
                            presence={u.online ? "online" : "offline"}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate font-semibold text-ink">
                                {u.firstName} {u.lastName}
                              </span>
                              <span className="text-xs text-muted">@{u.username}</span>
                              {u.role === "admin" && <Chip tone="accent">Admin</Chip>}
                              {u.accountStatus !== "active" && (
                                <Chip className="bg-danger/10 text-danger">{u.accountStatus}</Chip>
                              )}
                            </div>
                            <p className="truncate text-xs text-muted">
                              {u.email}
                              {u.lastLoginIp ? ` · Last IP: ${u.lastLoginIp}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setActionReason("");
                              setActionModal({ kind: "warn", user: u });
                            }}
                          >
                            Warn
                          </Button>
                          {u._id !== currentUser._id && (
                            <>
                              {u.accountStatus === "active" ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant="soft"
                                    onClick={() => {
                                      setActionReason("");
                                      setSuspendHours("24");
                                      setActionModal({ kind: "suspend", user: u });
                                    }}
                                  >
                                    Suspend
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="danger-soft"
                                    startIcon={<Ban size={14} />}
                                    onClick={() => {
                                      setActionReason("");
                                      setActionModal({ kind: "ban", user: u });
                                    }}
                                  >
                                    Ban
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="soft"
                                  startIcon={<UserCheck size={14} />}
                                  onClick={() => restoreUser(u._id)}
                                >
                                  Restore
                                </Button>
                              )}
                              <Button size="sm" variant="ghost" onClick={() => toggleRole(u)}>
                                {u.role === "admin" ? "Demote" : "Make admin"}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                startIcon={<LogOut size={14} />}
                                onClick={() => revokeSessions(u)}
                              >
                                Kick sessions
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "reports" && (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <Select value={reportStatus} onChange={(e) => setReportStatus(e.target.value)}>
                    <option value="">All statuses</option>
                    <option value="open">Open</option>
                    <option value="reviewing">Reviewing</option>
                    <option value="resolved">Resolved</option>
                    <option value="dismissed">Dismissed</option>
                  </Select>
                </div>

                {reports.length === 0 ? (
                  <EmptyState icon={Flag} title="No reports in this queue" />
                ) : (
                  <div className="space-y-3">
                    {reports.map((r) => (
                      <div key={r._id} className="rounded-2xl border border-line p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <Chip tone="accent">{r.reason}</Chip>
                              <Chip>{r.status}</Chip>
                              <span className="text-xs text-muted">
                                {new Date(r.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <p className="mt-2 text-sm text-ink">
                              <strong>@{r.reporter?.username || "unknown"}</strong> reported{" "}
                              <strong>@{r.reported?.username || "unknown"}</strong>
                              {r.reported?.accountStatus && r.reported.accountStatus !== "active" && (
                                <span className="ml-2 text-xs font-semibold text-danger">
                                  ({r.reported.accountStatus})
                                </span>
                              )}
                            </p>
                            {r.details && <p className="mt-1 text-sm text-muted">{r.details}</p>}
                            {r.messageSnapshot && (
                              <blockquote className="mt-2 rounded-xl bg-elevated px-3 py-2 text-xs text-ink">
                                “{r.messageSnapshot}”
                              </blockquote>
                            )}
                            {r.resolutionNote && (
                              <p className="mt-2 text-xs text-muted">
                                Resolution: {r.resolutionNote} (by @{r.handledBy?.username || "admin"})
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              variant="soft"
                              onClick={() => {
                                setActionReason("");
                                setReportAction("");
                                setActionModal({ kind: "report", report: r, status: "resolved" });
                              }}
                            >
                              Resolve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setActionReason("");
                                setReportAction("");
                                setActionModal({ kind: "report", report: r, status: "dismissed" });
                              }}
                            >
                              Dismiss
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "events" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Select
                    value={eventFilter.source}
                    onChange={(e) => setEventFilter({ ...eventFilter, source: e.target.value })}
                  >
                    <option value="">All sources</option>
                    <option value="server">Server</option>
                    <option value="client">Client</option>
                    <option value="socket">Socket</option>
                    <option value="security">Security</option>
                    <option value="webrtc">WebRTC</option>
                    <option value="queue">Queue</option>
                  </Select>
                  <Select
                    value={eventFilter.resolved}
                    onChange={(e) => setEventFilter({ ...eventFilter, resolved: e.target.value })}
                  >
                    <option value="false">Unresolved only</option>
                    <option value="true">Resolved only</option>
                    <option value="">All</option>
                  </Select>
                  <Button
                    size="sm"
                    variant="outline"
                    startIcon={<CheckCircle2 size={15} />}
                    onClick={resolveAllEvents}
                  >
                    Resolve all
                  </Button>
                </div>

                {events.length === 0 ? (
                  <EmptyState icon={Activity} title="No errors or logs matching filter" />
                ) : (
                  <div className="space-y-2.5">
                    {events.map((ev) => (
                      <div key={ev._id} className="rounded-2xl border border-line p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Chip
                                className={
                                  ev.level === "error" || ev.level === "critical"
                                    ? "bg-danger/10 text-danger"
                                    : "bg-warn/10 text-warn"
                                }
                              >
                                {ev.level}
                              </Chip>
                              <Chip>{ev.source}</Chip>
                              <span className="font-mono text-xs font-semibold text-ink">{ev.type}</span>
                              {ev.count > 1 && <Chip tone="accent">×{ev.count}</Chip>}
                              <span className="text-xs text-muted">
                                {new Date(ev.lastSeenAt || ev.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <p className="mt-1.5 text-sm text-ink">{ev.message}</p>
                            {(ev.path || ev.ip || ev.user?.username) && (
                              <p className="mt-1 text-xs text-muted">
                                {ev.method ? `${ev.method} ` : ""}
                                {ev.path || ""}
                                {ev.ip ? ` · IP: ${ev.ip}` : ""}
                                {ev.user?.username ? ` · @${ev.user.username}` : ""}
                              </p>
                            )}
                            {ev.stack && (
                              <pre className="mt-2 max-h-36 overflow-auto rounded-xl bg-elevated p-2.5 text-[11px] text-muted">
                                {ev.stack}
                              </pre>
                            )}
                          </div>
                          <Button
                            size="sm"
                            variant={ev.resolved ? "outline" : "soft"}
                            onClick={() => resolveEvent(ev._id, !ev.resolved)}
                          >
                            {ev.resolved ? "Reopen" : "Resolve"}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "audit" && (
              <div className="space-y-2">
                {auditLogs.length === 0 ? (
                  <EmptyState icon={ClipboardList} title="No audit actions recorded yet" />
                ) : (
                  auditLogs.map((log) => (
                    <div
                      key={log._id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line px-4 py-3 text-sm"
                    >
                      <div className="flex items-center gap-2.5">
                        <ShieldAlert size={16} className="shrink-0 text-accent" />
                        <span>
                          <strong>@{log.admin?.username || "admin"}</strong> — {log.summary || log.action}
                        </span>
                      </div>
                      <span className="text-xs text-muted">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </PageBody>

      <Modal
        open={Boolean(actionModal)}
        onClose={() => setActionModal(null)}
        title={
          actionModal?.kind === "warn"
            ? `Warn @${actionModal.user.username}`
            : actionModal?.kind === "suspend"
              ? `Suspend @${actionModal.user.username}`
              : actionModal?.kind === "ban"
                ? `Ban @${actionModal.user.username}`
                : `Handle report (${actionModal?.status})`
        }
        size="sm"
      >
        <form onSubmit={submitUserAction} className="flex flex-col gap-4">
          {actionModal?.kind === "suspend" && (
            <Select
              label="Duration"
              value={suspendHours}
              onChange={(e) => setSuspendHours(e.target.value)}
            >
              <option value="24">24 hours</option>
              <option value="72">3 days</option>
              <option value="168">7 days</option>
              <option value="0">Until manually lifted</option>
            </Select>
          )}
          {actionModal?.kind === "report" && actionModal.status === "resolved" && (
            <Select
              label="Account action (optional)"
              value={reportAction}
              onChange={(e) => setReportAction(e.target.value)}
            >
              <option value="">No account action</option>
              <option value="warn">Send warning</option>
              <option value="suspend">Suspend 24 hours</option>
              <option value="ban">Ban permanently</option>
            </Select>
          )}
          <Textarea
            label={actionModal?.kind === "warn" ? "Warning message" : "Reason / note"}
            rows={3}
            required={actionModal?.kind === "warn"}
            value={actionReason}
            onChange={(e) => setActionReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setActionModal(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              tone={actionModal?.kind === "ban" ? "danger" : "solid"}
              startIcon={actionModal?.kind === "ban" ? <AlertTriangle size={15} /> : <Shield size={15} />}
            >
              Confirm
            </Button>
          </div>
        </form>
      </Modal>
    </PageCard>
  );
};

export default AdminPage;
