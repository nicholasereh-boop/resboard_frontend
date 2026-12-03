import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const auth = { user: null, ready: true, logout: vi.fn() };
vi.mock("../auth/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("../api/staffDashboard", () => ({ getStaffDashboard: vi.fn() }));

import { getStaffDashboard } from "../api/staffDashboard";
import RequireStaffMember from "../auth/RequireStaffMember";
import StaffDashboardPage from "../pages/staff/StaffDashboardPage";

const mfa = { required: false, enabled: false, verified: false };
const reader = { email: "r@example.com", is_staff: false, is_superuser: false, mfa };
const staff = { email: "s@example.com", display_name: "Sam", is_staff: true, is_superuser: false, mfa };
const boss = { email: "b@example.com", is_staff: true, is_superuser: true, mfa };

const dashboard = {
  stories: {
    total: 2,
    counts: { draft: 1, scheduled: 0, published: 1, archived: 0 },
    totals: { views: 12, likes: 3, comments: 1 },
    recent: [{ id: 9, title: "My first story", slug: "my-first-story", status: "published", updated_at: "2026-11-01T10:00:00Z", view_count: 12, like_count: 3, comment_count: 1 }],
  },
  comments: { pending: 4 },
};

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/staff"]}>
        <Routes>
          <Route path="/" element={<p>home page</p>} />
          <Route path="/login" element={<p>login page</p>} />
          <Route path="/admin/stories" element={<p>full admin</p>} />
          <Route path="/staff" element={<RequireStaffMember><StaffDashboardPage /></RequireStaffMember>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.user = null;
  auth.ready = true;
  getStaffDashboard.mockResolvedValue(dashboard);
});

describe("staff dashboard guard", () => {
  it("sends a visitor to the login page", () => {
    show();
    expect(screen.getByText("login page")).toBeTruthy();
  });

  it("sends a reader to the public site", () => {
    auth.user = reader;
    show();
    expect(screen.getByText("home page")).toBeTruthy();
    expect(getStaffDashboard).not.toHaveBeenCalled();
  });

  it("sends a superuser to the full admin", () => {
    auth.user = boss;
    show();
    expect(screen.getByText("full admin")).toBeTruthy();
    expect(getStaffDashboard).not.toHaveBeenCalled();
  });
});

describe("staff dashboard page", () => {
  it("shows the staff member's own work with links to the existing editors", async () => {
    auth.user = staff;
    show();
    const link = await screen.findByRole("link", { name: "My first story" });
    expect(link.getAttribute("href")).toBe("/staff/stories/9/edit");
    expect(screen.getByRole("link", { name: "New story" }).getAttribute("href")).toBe("/staff/stories/new");
    expect(screen.getByText("Comments waiting on my stories").closest("a").getAttribute("href")).toBe("/admin/comments");
    expect(screen.getByText("4")).toBeTruthy();
    expect(screen.getByText(/3 likes · 1 comment\b/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Manage stories" })).toBeNull();
  });

  it("shows a friendly error when the server refuses", async () => {
    auth.user = staff;
    getStaffDashboard.mockRejectedValue({ friendly: "Something went wrong. Please try again." });
    show();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Something went wrong"));
  });
});