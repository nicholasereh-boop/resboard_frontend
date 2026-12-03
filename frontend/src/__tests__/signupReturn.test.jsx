import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const auth = { user: null, ready: true, register: vi.fn() };
vi.mock("../auth/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("../api", () => ({ providers: vi.fn().mockResolvedValue({ google: false }) }));

import PageMemory from "../components/PageMemory";
import RegisterPage from "../pages/auth/RegisterPage";
import { recallPage, rememberPage, returnPageFor } from "../utils/returnPage";

const GOOD = "Correct-horse-battery-9";

function LoginProbe() {
  const { state } = useLocation();
  return <p>login wants: {state?.from || "nothing"}</p>;
}

function Landed() {
  const { pathname, search, hash } = useLocation();
  return <p>landed on: {pathname}{search}{hash}</p>;
}

function show(entries) {
  return render(
    <MemoryRouter initialEntries={entries}>
      <PageMemory />
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginProbe />} />
        <Route path="*" element={<Landed />} />
      </Routes>
    </MemoryRouter>
  );
}

function signUp() {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: GOOD } });
  fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: GOOD } });
  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  auth.user = null;
  auth.ready = true;
  auth.register.mockResolvedValue({ message: "ok" });
});

describe("page memory", () => {
  it("remembers ordinary pages with their query and #section, but never the log-in or sign-up pages", () => {
    rememberPage("/search?q=react#results");
    expect(recallPage()).toBe("/search?q=react#results");
    rememberPage("/register");
    rememberPage("/login?x=1");
    rememberPage("//evil.example");
    expect(recallPage()).toBe("/search?q=react#results");
  });

  it("upgrades a bare path to the exact remembered page, and keeps what it was given otherwise", () => {
    rememberPage("/stories/my-story?ref=home#comments");
    expect(returnPageFor("/stories/my-story")).toBe("/stories/my-story?ref=home#comments");
    expect(returnPageFor("/stories/other")).toBe("/stories/other");
    expect(returnPageFor(undefined)).toBe("/stories/my-story?ref=home#comments");
  });
});

describe("sign-up signs the new member in and returns to the exact page", () => {
  it("goes straight back to the page the person was on, with no log-in step", async () => {
    auth.register.mockResolvedValue({ id: 5, email: "new@example.com", is_staff: false });
    rememberPage("/stories/my-story?ref=home#comments");
    show([{ pathname: "/register", state: { from: "/stories/my-story" } }]);
    signUp();
    expect(await screen.findByText("landed on: /stories/my-story?ref=home#comments")).toBeTruthy();
    expect(screen.queryByText(/login wants/)).toBeNull();
  });

  it("goes to the home page when there is no page to return to", async () => {
    auth.register.mockResolvedValue({ id: 5, email: "new@example.com", is_staff: false });
    show(["/register"]);
    signUp();
    expect(await screen.findByText("landed on: /")).toBeTruthy();
  });

  it("an address that already had an account is not logged in: it is told to log in, carrying the page", async () => {
    auth.register.mockResolvedValue(null);
    rememberPage("/stories/my-story?ref=home#comments");
    show([{ pathname: "/register", state: { from: "/stories/my-story" } }]);
    signUp();
    expect(await screen.findByText(/take you back to where you were/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Go to log in" }));
    expect(screen.getByText("login wants: /stories/my-story?ref=home#comments")).toBeTruthy();
  });

  it("works when /register is opened with no state, using the page watched just before", () => {
    show(["/stories/a-story?page=2", "/register"]);
    expect(recallPage()).toBe("/stories/a-story?page=2");
  });
});