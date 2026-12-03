// The staff dashboard endpoint (backend: apps/staff_workspace). Everything in the answer belongs to the logged-in staff member.
import { api, data } from "./client";

export const getStaffDashboard = () => api.get("/staff/dashboard/").then(data);