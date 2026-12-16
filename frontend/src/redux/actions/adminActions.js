import api from "../../api";

export const fetchAdminOverview = () => async () => {
  const { data } = await api.get("/admin/overview");
  return data;
};

export const fetchAdminUsers = (params) => async () => {
  const { data } = await api.get(`/admin/users?${params.toString()}`);
  return data;
};

export const fetchAdminReports = (params) => async () => {
  const { data } = await api.get(`/admin/reports?${params.toString()}`);
  return data;
};

export const fetchAdminEvents = (params) => async () => {
  const { data } = await api.get(`/admin/events?${params.toString()}`);
  return data;
};

export const fetchAdminAudit = () => async () => {
  const { data } = await api.get("/admin/audit");
  return data || [];
};

export const warnAdminUser = (userId, message) => async () => {
  await api.post(`/admin/users/${userId}/warn`, { message });
};

export const suspendAdminUser = (userId, { hours, reason }) => async () => {
  await api.put(`/admin/users/${userId}/suspend`, { hours, reason });
};

export const banAdminUser = (userId, reason) => async () => {
  await api.put(`/admin/users/${userId}/ban`, { reason });
};

export const restoreAdminUser = (userId) => async () => {
  await api.put(`/admin/users/${userId}/restore`);
};

export const setAdminUserRole = (userId, role) => async () => {
  await api.put(`/admin/users/${userId}/role`, { role });
};

export const revokeAdminUserSessions = (userId) => async () => {
  const { data } = await api.post(`/admin/users/${userId}/revoke-sessions`);
  return data;
};

export const resolveAdminReport = (reportId, payload) => async () => {
  await api.put(`/admin/reports/${reportId}`, payload);
};

export const resolveAdminEvent = (eventId, resolved) => async () => {
  await api.put(`/admin/events/${eventId}/resolve`, { resolved });
};

export const resolveAllAdminEvents = () => async () => {
  await api.post("/admin/events/resolve-all");
};
