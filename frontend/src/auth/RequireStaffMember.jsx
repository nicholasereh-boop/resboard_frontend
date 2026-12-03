import { Navigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import RequireStaff from "./RequireStaff";

// Guard for the staff dashboard: staff who are NOT superusers. Frontend guard = convenience only; the server
// (/api/v1/staff/dashboard/) refuses everybody else.
//   not logged in / reader / two-step needed -> handled by RequireStaff
//   superuser                                 -> the full admin, which has everything the dashboard offers
export default function RequireStaffMember({ children }) {
  return (
    <RequireStaff>
      <NotSuperuser>{children}</NotSuperuser>
    </RequireStaff>
  );
}

function NotSuperuser({ children }) {
  const { user } = useAuth();
  if (user?.is_superuser) return <Navigate to="/admin/stories" replace />;
  return children;
}