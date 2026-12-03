// The staff dashboard routes, kept in one place so App.jsx only needs to spread them in. Every page is for staff who are not
// superusers (the server checks too). The news pages exist only when the News feature is on (VITE_FEATURE_NEWS=true).
import RequireStaffMember from "../../auth/RequireStaffMember";
import { FEATURE_NEWS } from "../../features";
import StaffDashboardPage from "./StaffDashboardPage";
import StaffNewsPage from "./StaffNewsPage";
import StaffStoryPage from "./StaffStoryPage";

const guarded = (element) => <RequireStaffMember>{element}</RequireStaffMember>;

export const staffRoutes = [
  { path: "/staff", element: guarded(<StaffDashboardPage />) },
  { path: "/staff/stories/new", element: guarded(<StaffStoryPage />) },
  { path: "/staff/stories/:id/edit", element: guarded(<StaffStoryPage />) },
  ...(FEATURE_NEWS
    ? [
        { path: "/staff/news/new", element: guarded(<StaffNewsPage />) },
        { path: "/staff/news/:id/edit", element: guarded(<StaffNewsPage />) },
      ]
    : []),
];