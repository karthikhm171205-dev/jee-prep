"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
  X,
  XCircle,
} from "lucide-react";
import {
  AllResultsFeed,
  StudentResultsModal,
  type AdminUserSummaryRow,
} from "@/components/AdminResultsPanel";

interface AdminSession {
  userId: string;
  name: string;
  email: string;
  avatarInitials: string;
  role: "ADMIN";
}

type AdminUserRow = AdminUserSummaryRow;

const TARGET_LABELS: Record<"MAINS" | "ADVANCED" | "BOTH", string> = {
  MAINS: "JEE Main",
  ADVANCED: "JEE Advanced",
  BOTH: "Main + Adv",
};

export function AdminPanelClient() {
  const [admin, setAdmin] = useState<AdminSession | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"USERS" | "RESULTS">("USERS");
  const [selectedResultUser, setSelectedResultUser] =
    useState<AdminUserRow | null>(null);

  // Admin login form
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPwd, setShowLoginPwd] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | "USER" | "ADMIN">("ALL");
  const [targetFilter, setTargetFilter] = useState<
    "ALL" | "MAINS" | "ADVANCED" | "BOTH"
  >("ALL");

  // Edit modal state
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editTarget, setEditTarget] = useState<"MAINS" | "ADVANCED" | "BOTH">(
    "BOTH"
  );
  const [editRole, setEditRole] = useState<"USER" | "ADMIN">("USER");
  const [editActive, setEditActive] = useState(true);
  const [editNotes, setEditNotes] = useState("");
  const [editNewPassword, setEditNewPassword] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Add user modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [addName, setAddName] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addPassword, setAddPassword] = useState("");
  const [addTarget, setAddTarget] = useState<"MAINS" | "ADVANCED" | "BOTH">(
    "BOTH"
  );
  const [addRole, setAddRole] = useState<"USER" | "ADMIN">("USER");
  const [addNotes, setAddNotes] = useState("");
  const [savingAdd, setSavingAdd] = useState(false);

  const fetchAdminAndUsers = useCallback(async () => {
    const meRes = await fetch("/api/admin/me", { cache: "no-store" });
    const meJson = meRes.ok ? await meRes.json() : { admin: null };

    if (!meJson.admin) {
      return { admin: null as AdminSession | null, users: [] as AdminUserRow[] };
    }

    const usersRes = await fetch("/api/admin/users", { cache: "no-store" });
    if (!usersRes.ok) {
      const err = await usersRes.json().catch(() => ({}));
      throw new Error(err.error || "Failed to load users.");
    }
    const usersJson = await usersRes.json();
    return {
      admin: meJson.admin as AdminSession,
      users: (usersJson.users ?? []) as AdminUserRow[],
    };
  }, []);

  const refreshUsers = useCallback(async () => {
    setErrorMsg(null);
    try {
      const data = await fetchAdminAndUsers();
      setAdmin(data.admin);
      setUsers(data.users);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to refresh users."
      );
    }
  }, [fetchAdminAndUsers]);

  useEffect(() => {
    let cancelled = false;
    fetchAdminAndUsers()
      .then((data) => {
        if (cancelled) return;
        setAdmin(data.admin);
        setUsers(data.users);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : "Failed to load admin panel."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchAdminAndUsers]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Admin login failed.");
      }
      setLoginPassword("");
      await refreshUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Admin login failed.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleAdminLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setAdmin(null);
    setUsers([]);
    setStatusBanner(null);
  };

  const openEditModal = (u: AdminUserRow) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditEmail(u.email);
    setEditTarget(u.targetExam);
    setEditRole(u.role);
    setEditActive(u.isActive);
    setEditNotes(u.notes ?? "");
    setEditNewPassword("");
    setModalError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingEdit(true);
    setModalError(null);
    try {
      const res = await fetch(`/api/admin/users/${editingUser._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          email: editEmail,
          targetExam: editTarget,
          role: editRole,
          isActive: editActive,
          notes: editNotes,
          newPassword: editNewPassword || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update user.");
      }
      setEditingUser(null);
      setStatusBanner(`Updated user "${data.user.name}" successfully.`);
      await refreshUsers();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Failed to update user."
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAdd(true);
    setModalError(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: addName,
          email: addEmail,
          password: addPassword,
          targetExam: addTarget,
          role: addRole,
          notes: addNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create user.");
      }
      setShowAddModal(false);
      setAddName("");
      setAddEmail("");
      setAddPassword("");
      setAddTarget("BOTH");
      setAddRole("USER");
      setAddNotes("");
      setStatusBanner(`Created user "${data.user.name}" successfully.`);
      await refreshUsers();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Failed to create user."
      );
    } finally {
      setSavingAdd(false);
    }
  };

  const handleDeleteUser = async (u: AdminUserRow) => {
    if (u._id === admin?.userId) return;
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${u._id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete user.");
      }
      setStatusBanner(`Deleted user "${u.name}" and their attempt history.`);
      await refreshUsers();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to delete user."
      );
    }
  };

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      if (targetFilter !== "ALL" && u.targetExam !== targetFilter) return false;
      if (
        q &&
        !u.name.toLowerCase().includes(q) &&
        !u.email.toLowerCase().includes(q) &&
        !(u.notes ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [users, searchQuery, roleFilter, targetFilter]);

  const metrics = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.isActive).length;
    const admins = users.filter((u) => u.role === "ADMIN").length;
    const totalAttempts = users.reduce((acc, u) => acc + u.attemptCount, 0);
    const submittedAttempts = users.reduce((acc, u) => acc + u.submittedCount, 0);
    return { total, active, admins, totalAttempts, submittedAttempts };
  }, [users]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Loading Admin Panel...
      </div>
    );
  }

  // ==================== ADMIN LOGIN VIEW ====================
  if (!admin) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
        <header className="border-b border-slate-800 bg-slate-900">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Student Portal
            </Link>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
              <Shield className="h-4 w-4" />
              Restricted Admin Console
            </span>
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-4 py-12">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-xl">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white">
                  Admin Panel Sign In
                </h1>
                <p className="text-xs text-slate-400">
                  Enter your unique admin password to manage users and details.
                </p>
              </div>
            </div>

            {errorMsg && (
              <div className="mb-4 rounded-lg border border-red-500/40 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-200">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-password"
                  className="mb-1.5 block text-xs font-medium text-slate-300"
                >
                  Unique Admin Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="admin-password"
                    name="password"
                    type={showLoginPwd ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter unique admin password"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2.5 pr-10 pl-9 text-sm text-white placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPwd((p) => !p)}
                    aria-label={showLoginPwd ? "Hide password" : "Show password"}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-200"
                  >
                    {showLoginPwd ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loggingIn}
                className="w-full rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
              >
                {loggingIn ? "Verifying Admin..." : "Sign In to Admin Panel"}
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  // ==================== AUTHENTICATED ADMIN DASHBOARD ====================
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Admin Top Header */}
      <header className="border-b border-slate-800 bg-slate-950 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight">
                JEE PYQ CBT &mdash; Admin Panel
              </h1>
              <p className="text-xs text-slate-400">
                User Directory, Role Management &amp; Account Editor
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              Student Portal
            </Link>

            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 py-1 pr-1.5 pl-2.5">
              <span className="text-xs font-semibold text-amber-400">
                {admin.name}
              </span>
              <button
                type="button"
                onClick={handleAdminLogout}
                className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
              >
                <LogOut className="h-3 w-3" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        {statusBanner && (
          <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              {statusBanner}
            </span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-emerald-700 hover:text-emerald-950"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Registered Users</span>
              <Users className="h-4 w-4 text-slate-700" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
              {metrics.total}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Active Accounts</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-emerald-700">
              {metrics.active}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Administrators</span>
              <Shield className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
              {metrics.admins}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Test Attempts</span>
              <ClipboardList className="h-4 w-4 text-blue-600" />
            </div>
            <div className="mt-2 flex items-baseline gap-2 font-mono text-2xl font-bold text-slate-900">
              <span>{metrics.totalAttempts}</span>
              <span className="text-xs font-medium text-emerald-700">
                ({metrics.submittedAttempts} submitted)
              </span>
            </div>
          </div>
        </section>

        {/* Admin Section Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("USERS")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
              activeTab === "USERS"
                ? "bg-slate-900 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Users &amp; Accounts ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("RESULTS")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
              activeTab === "RESULTS"
                ? "bg-slate-900 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            All Student Results ({metrics.totalAttempts})
          </button>
        </div>

        {/* Controls Bar */}
        {activeTab === "RESULTS" ? (
          <AllResultsFeed
            users={users}
            onOpenStudentResults={(u) => setSelectedResultUser(u)}
          />
        ) : (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                All Users Database ({filteredUsers.length})
              </h2>
              <p className="text-xs text-slate-500">
                View, search, create, edit details, reset passwords, or toggle
                account status.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="admin-user-search"
                  name="adminUserSearch"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, email, notes..."
                  aria-label="Search users"
                  className="w-56 rounded-lg border border-slate-300 py-1.5 pr-3 pl-8 text-xs focus:border-slate-900 focus:outline-none"
                />
              </div>

              <select
                id="admin-role-filter"
                name="roleFilter"
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) =>
                  setRoleFilter(e.target.value as "ALL" | "USER" | "ADMIN")
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All Roles</option>
                <option value="USER">Students (USER)</option>
                <option value="ADMIN">Admins (ADMIN)</option>
              </select>

              <select
                id="admin-target-filter"
                name="targetFilter"
                aria-label="Filter by target exam"
                value={targetFilter}
                onChange={(e) =>
                  setTargetFilter(
                    e.target.value as "ALL" | "MAINS" | "ADVANCED" | "BOTH"
                  )
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All Target Exams</option>
                <option value="BOTH">Main + Adv</option>
                <option value="MAINS">JEE Main</option>
                <option value="ADVANCED">JEE Advanced</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setShowAddModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Add User
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4">User</th>
                  <th className="px-3 py-2.5">Target Exam</th>
                  <th className="px-3 py-2.5">Role</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Attempts / Avg</th>
                  <th className="px-3 py-2.5">Notes</th>
                  <th className="px-3 py-2.5">Joined</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => {
                  const isSelf = u._id === admin.userId;
                  return (
                    <tr key={u._id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">
                            {u.avatarInitials}
                          </span>
                          <div>
                            <div className="font-semibold text-slate-900">
                              {u.name}
                              {isSelf && (
                                <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {u.email}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <span className="rounded bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                          {TARGET_LABELS[u.targetExam]}
                        </span>
                      </td>

                      <td className="px-3 py-3">
                        <span
                          className={`rounded px-2 py-0.5 font-semibold ${
                            u.role === "ADMIN"
                              ? "bg-amber-100 text-amber-900"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>

                      <td className="px-3 py-3">
                        {u.isActive ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                            <XCircle className="h-3 w-3" />
                            Disabled
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-3">
                        <div className="font-mono text-slate-700">
                          {u.attemptCount} ({u.submittedCount} done)
                          {u.avgPercentage !== null && (
                            <span className="ml-1 text-slate-500">
                              &middot; Avg {u.avgPercentage}%
                            </span>
                          )}
                        </div>
                        {u.latestResult && (
                          <div className="mt-0.5 text-[11px] text-blue-700">
                            Latest: {u.latestResult.totalScore}/
                            {u.latestResult.maxScore} (
                            {u.latestResult.percentage.toFixed(1)}%)
                          </div>
                        )}
                      </td>

                      <td className="max-w-44 truncate px-3 py-3 text-slate-500">
                        {u.notes || "—"}
                      </td>

                      <td className="px-3 py-3 text-slate-500">
                        {new Date(u.createdAt).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>

                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedResultUser(u)}
                            className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 font-medium text-blue-700 hover:bg-blue-100"
                          >
                            <BarChart3 className="h-3 w-3" />
                            Results ({u.attemptCount})
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>

                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u)}
                              title="Delete user"
                              className="rounded-md border border-slate-200 p-1.5 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        )}
      </main>

      {/* INDIVIDUAL STUDENT RESULTS MODAL */}
      {selectedResultUser && (
        <StudentResultsModal
          user={selectedResultUser}
          onClose={() => setSelectedResultUser(null)}
        />
      )}

      {/* EDIT USER MODAL */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Edit User Details &mdash; {editingUser.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {modalError}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-3.5 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-name"
                    className="mb-1 block font-medium text-slate-700"
                  >
                    Full Name
                  </label>
                  <input
                    id="edit-name"
                    name="editName"
                    type="text"
                    required
                    minLength={2}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-email"
                    className="mb-1 block font-medium text-slate-700"
                  >
                    Email Address
                  </label>
                  <input
                    id="edit-email"
                    name="editEmail"
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="edit-target"
                    className="mb-1 block font-medium text-slate-700"
                  >
                    Target Exam
                  </label>
                  <select
                    id="edit-target"
                    name="editTarget"
                    value={editTarget}
                    onChange={(e) =>
                      setEditTarget(
                        e.target.value as "MAINS" | "ADVANCED" | "BOTH"
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                  >
                    <option value="BOTH">Main + Adv</option>
                    <option value="MAINS">JEE Main</option>
                    <option value="ADVANCED">JEE Advanced</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="edit-role"
                    className="mb-1 block font-medium text-slate-700"
                  >
                    Role
                  </label>
                  <select
                    id="edit-role"
                    name="editRole"
                    value={editRole}
                    onChange={(e) =>
                      setEditRole(e.target.value as "USER" | "ADMIN")
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                  >
                    <option value="USER">USER (Student)</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="edit-status"
                    className="mb-1 block font-medium text-slate-700"
                  >
                    Account Status
                  </label>
                  <select
                    id="edit-status"
                    name="editStatus"
                    value={editActive ? "ACTIVE" : "DISABLED"}
                    onChange={(e) =>
                      setEditActive(e.target.value === "ACTIVE")
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="DISABLED">Disabled</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-password"
                  className="mb-1 block font-medium text-slate-700"
                >
                  Reset Password (optional)
                </label>
                <input
                  id="edit-password"
                  name="editNewPassword"
                  type="password"
                  value={editNewPassword}
                  onChange={(e) => setEditNewPassword(e.target.value)}
                  placeholder="Leave blank to keep existing password"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-notes"
                  className="mb-1 block font-medium text-slate-700"
                >
                  Admin Notes / Remarks
                </label>
                <textarea
                  id="edit-notes"
                  name="editNotes"
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Batch, coaching notes, remarks..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD USER MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Create New User
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {modalError}
              </div>
            )}

            <form onSubmit={handleAddUser} className="space-y-3.5 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="add-name"
                    className="mb-1 block font-medium text-slate-700"
                  >
                    Full Name
                  </label>
                  <input
                    id="add-name"
                    name="addName"
                    type="text"
                    required
                    minLength={2}
                    value={addName}
                    onChange={(e) => setAddName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="add-email"
                    className="mb-1 block font-medium text-slate-700"
                  >
                    Email Address
                  </label>
                  <input
                    id="add-email"
                    name="addEmail"
                    type="email"
                    required
                    value={addEmail}
                    onChange={(e) => setAddEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="add-password"
                    className="mb-1 block font-medium text-slate-700"
                  >
                    Password
                  </label>
                  <input
                    id="add-password"
                    name="addPassword"
                    type="password"
                    required
                    minLength={6}
                    value={addPassword}
                    onChange={(e) => setAddPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="add-target"
                    className="mb-1 block font-medium text-slate-700"
                  >
                    Target Exam
                  </label>
                  <select
                    id="add-target"
                    name="addTarget"
                    value={addTarget}
                    onChange={(e) =>
                      setAddTarget(
                        e.target.value as "MAINS" | "ADVANCED" | "BOTH"
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                  >
                    <option value="BOTH">Main + Adv</option>
                    <option value="MAINS">JEE Main</option>
                    <option value="ADVANCED">JEE Advanced</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="add-role"
                    className="mb-1 block font-medium text-slate-700"
                  >
                    Role
                  </label>
                  <select
                    id="add-role"
                    name="addRole"
                    value={addRole}
                    onChange={(e) =>
                      setAddRole(e.target.value as "USER" | "ADMIN")
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                  >
                    <option value="USER">USER (Student)</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="add-notes"
                  className="mb-1 block font-medium text-slate-700"
                >
                  Notes
                </label>
                <textarea
                  id="add-notes"
                  name="addNotes"
                  rows={2}
                  value={addNotes}
                  onChange={(e) => setAddNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAdd}
                  className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingAdd ? "Creating..." : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
