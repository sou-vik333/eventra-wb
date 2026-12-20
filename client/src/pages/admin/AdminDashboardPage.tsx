import { useCallback, useEffect, useState } from "react";
import {
  type AdminAuditLogItem,
  type AdminOverviewStats,
  type AdminReviewItem,
  type AdminUserItem,
  type AdminVendorItem,
  getAdminAuditLogs,
  getAdminOverview,
  getAdminReviews,
  getAdminUsers,
  getAdminVendors,
  moderateAdminReview,
  updateAdminUserStatus,
  updateAdminVendor,
} from "../../services/admin.service";

type AdminTab =
  | "VENDORS"
  | "REVIEWS"
  | "USERS"
  | "AUDIT_LOGS";

function formatPrice(amount: number) {
  return `₹${Number(amount || 0).toLocaleString("en-IN")}`;
}

function getCurrentUserId(): number | null {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as { id?: number };
    return typeof parsed.id === "number" ? parsed.id : null;
  } catch {
    return null;
  }
}

function getVendorStatusBadge(
  status: AdminVendorItem["status"],
) {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-100 text-emerald-800";
    case "PENDING":
      return "bg-amber-100 text-amber-800";
    case "SUSPENDED":
      return "bg-orange-100 text-orange-800";
    case "REJECTED":
      return "bg-red-100 text-red-800";
    default:
      return "bg-gray-100 text-gray-800";
  }
}

function getReviewStatusBadge(
  status: AdminReviewItem["status"],
) {
  switch (status) {
    case "PUBLISHED":
      return "bg-emerald-100 text-emerald-800";
    case "PENDING":
      return "bg-amber-100 text-amber-800";
    case "HIDDEN":
      return "bg-gray-200 text-gray-800";
    case "REJECTED":
      return "bg-red-100 text-red-800";
    default:
      return "bg-gray-100 text-gray-800";
  }
}

function AdminDashboardPage() {
  const currentAdminId = getCurrentUserId();

  const [activeTab, setActiveTab] =
    useState<AdminTab>("VENDORS");
  const [stats, setStats] =
    useState<AdminOverviewStats | null>(null);
  const [vendors, setVendors] = useState<AdminVendorItem[]>(
    [],
  );
  const [reviews, setReviews] = useState<AdminReviewItem[]>(
    [],
  );
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<
    AdminAuditLogItem[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchAdminData = useCallback(async () => {
    const [
      overviewRes,
      vendorsRes,
      reviewsRes,
      usersRes,
      logsRes,
    ] = await Promise.all([
      getAdminOverview(),
      getAdminVendors(),
      getAdminReviews(),
      getAdminUsers(),
      getAdminAuditLogs(),
    ]);

    setStats(overviewRes?.data?.stats ?? null);
    setVendors(vendorsRes?.data?.vendors ?? []);
    setReviews(reviewsRes?.data?.reviews ?? []);
    setUsers(usersRes?.data?.users ?? []);
    setAuditLogs(logsRes?.data?.logs ?? []);
  }, []);

  async function refreshAdminData() {
    try {
      setLoading(true);
      setError("");
      await fetchAdminData();
    } catch (err: unknown) {
      const apiMsg =
        typeof err === "object" &&
        err !== null &&
        "response" in err
          ? (
              err as {
                response?: { data?: { message?: string } };
              }
            ).response?.data?.message
          : undefined;

      setError(
        apiMsg ||
          "Unable to load admin governance data. Ensure you are logged in with an ADMIN account.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function loadInitial() {
      try {
        const [
          overviewRes,
          vendorsRes,
          reviewsRes,
          usersRes,
          logsRes,
        ] = await Promise.all([
          getAdminOverview(),
          getAdminVendors(),
          getAdminReviews(),
          getAdminUsers(),
          getAdminAuditLogs(),
        ]);

        if (!cancelled) {
          setStats(overviewRes?.data?.stats ?? null);
          setVendors(vendorsRes?.data?.vendors ?? []);
          setReviews(reviewsRes?.data?.reviews ?? []);
          setUsers(usersRes?.data?.users ?? []);
          setAuditLogs(logsRes?.data?.logs ?? []);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const apiMsg =
            typeof err === "object" &&
            err !== null &&
            "response" in err
              ? (
                  err as {
                    response?: {
                      data?: { message?: string };
                    };
                  }
                ).response?.data?.message
              : undefined;

          setError(
            apiMsg ||
              "Unable to load admin governance data. Ensure you are logged in with an ADMIN account.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadInitial();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleVendorGovernance(
    vendorId: number,
    status: AdminVendorItem["status"],
    isVerified: boolean,
  ) {
    try {
      setBusyId(`vendor-${vendorId}`);
      setActionMessage("");
      setError("");

      await updateAdminVendor(vendorId, {
        status,
        isVerified,
      });

      setActionMessage(
        `Vendor #${vendorId} updated to ${status}.`,
      );
      await fetchAdminData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to update vendor status.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleReviewModeration(
    reviewId: number,
    status: AdminReviewItem["status"],
  ) {
    try {
      setBusyId(`review-${reviewId}`);
      setActionMessage("");
      setError("");

      await moderateAdminReview(reviewId, {
        status,
      });

      setActionMessage(
        `Review #${reviewId} marked as ${status}.`,
      );
      await fetchAdminData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to moderate review.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleUser(
    userId: number,
    isActive: boolean,
  ) {
    try {
      setBusyId(`user-${userId}`);
      setActionMessage("");
      setError("");

      const res = await updateAdminUserStatus(userId, {
        isActive,
      });

      const updatedUser = res?.data?.user as
        | AdminUserItem
        | undefined;

      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId
            ? {
                ...u,
                isActive:
                  updatedUser?.isActive ?? isActive,
              }
            : u,
        ),
      );

      setActionMessage(
        `User #${userId} ${isActive ? "activated" : "deactivated"}.`,
      );
      await fetchAdminData();
    } catch (err: unknown) {
      const apiMsg =
        typeof err === "object" &&
        err !== null &&
        "response" in err
          ? (
              err as {
                response?: { data?: { message?: string } };
              }
            ).response?.data?.message
          : undefined;

      setError(
        apiMsg ||
          (err instanceof Error
            ? err.message
            : "Failed to update user account."),
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-block rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-700">
            Eventra WB Governance
          </span>
          <h1 className="mt-2 text-3xl font-bold text-gray-900">
            Admin Control Center
          </h1>
          <p className="mt-1 text-gray-600">
            Verify West Bengal vendors, moderate customer reviews, and audit platform activity.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshAdminData()}
          className="self-start rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Refresh Data
        </button>
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {actionMessage && (
        <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-sm text-emerald-800">
            {actionMessage}
          </p>
        </div>
      )}

      {stats && (
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium uppercase text-gray-500">
              Platform Revenue
            </p>
            <p className="mt-2 text-2xl font-bold text-gray-900">
              {formatPrice(stats.totalRevenue)}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {stats.totalBookings} total bookings
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium uppercase text-gray-500">
              Vendors
            </p>
            <p className="mt-2 text-2xl font-bold text-gray-900">
              {stats.totalVendors}
            </p>
            <p className="mt-1 text-xs text-amber-600">
              {stats.pendingVendors} pending verification
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium uppercase text-gray-500">
              Verified Vendors
            </p>
            <p className="mt-2 text-2xl font-bold text-emerald-600">
              {stats.verifiedVendors}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Active on Eventra WB
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium uppercase text-gray-500">
              Review Queue
            </p>
            <p className="mt-2 text-2xl font-bold text-gray-900">
              {stats.pendingReviews}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              of {stats.totalReviews} total reviews
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium uppercase text-gray-500">
              Users & Events
            </p>
            <p className="mt-2 text-2xl font-bold text-gray-900">
              {stats.totalUsers}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {stats.totalEvents} planned events
            </p>
          </div>
        </div>
      )}

      <div className="mb-6 flex flex-wrap gap-2 border-b border-gray-200 pb-4">
        {(
          [
            ["VENDORS", `Vendors (${vendors.length})`],
            ["REVIEWS", `Reviews (${reviews.length})`],
            ["USERS", `Users (${users.length})`],
            ["AUDIT_LOGS", `Audit Logs (${auditLogs.length})`],
          ] as [AdminTab, string][]
        ).map(([tabKey, label]) => (
          <button
            key={tabKey}
            type="button"
            onClick={() => setActiveTab(tabKey)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              activeTab === tabKey
                ? "bg-gray-900 text-white"
                : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
          <p className="text-gray-600">
            Loading governance records...
          </p>
        </div>
      ) : (
        <>
          {activeTab === "VENDORS" && (
            <div className="space-y-4">
              {vendors.map((vendor) => {
                const isBusy =
                  busyId === `vendor-${vendor.id}`;
                const isAlreadyApproved =
                  vendor.status === "ACTIVE" &&
                  vendor.isVerified;

                return (
                  <div
                    key={vendor.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-lg font-semibold text-gray-900">
                          {vendor.businessName}
                        </h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${getVendorStatusBadge(
                            vendor.status,
                          )}`}
                        >
                          {vendor.status}
                        </span>
                        {vendor.isVerified && (
                          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                            Verified Badge
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-sm text-gray-600">
                        Owner: {vendor.ownerName || "N/A"} (
                        {vendor.ownerEmail ||
                          vendor.email ||
                          "No email"}
                        ) • Phone: {vendor.phone || "N/A"}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        Bookings: {vendor.totalBookings} •
                        Rating: {vendor.averageRating} ★ (
                        {vendor.publishedReviewCount} published)
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {!isAlreadyApproved && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleVendorGovernance(
                              vendor.id,
                              "ACTIVE",
                              true,
                            )
                          }
                          className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          Approve & Verify
                        </button>
                      )}

                      {vendor.status !== "SUSPENDED" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleVendorGovernance(
                              vendor.id,
                              "SUSPENDED",
                              false,
                            )
                          }
                          className="rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-medium text-white hover:bg-amber-600 disabled:opacity-50"
                        >
                          Suspend
                        </button>
                      )}

                      {vendor.status !== "REJECTED" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleVendorGovernance(
                              vendor.id,
                              "REJECTED",
                              false,
                            )
                          }
                          className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {vendors.length === 0 && (
                <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-600">
                  No vendors registered yet.
                </div>
              )}
            </div>
          )}

          {activeTab === "REVIEWS" && (
            <div className="space-y-4">
              {reviews.map((review) => {
                const isBusy =
                  busyId === `review-${review.id}`;
                return (
                  <div
                    key={review.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center"
                  >
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-semibold text-gray-900">
                          Review #{review.id}
                        </span>
                        <span className="text-sm font-semibold text-amber-600">
                          {"★".repeat(review.rating)}
                          {"☆".repeat(5 - review.rating)}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${getReviewStatusBadge(
                            review.status,
                          )}`}
                        >
                          {review.status}
                        </span>
                      </div>

                      <p className="mt-1 text-sm text-gray-600">
                        Customer: {review.customerName} →
                        Vendor: {review.vendorName} (Booking #
                        {review.bookingId})
                      </p>

                      {review.comment && (
                        <p className="mt-2 rounded-lg bg-gray-50 p-3 text-sm text-gray-800">
                          "{review.comment}"
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {review.status !== "PUBLISHED" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleReviewModeration(
                              review.id,
                              "PUBLISHED",
                            )
                          }
                          className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          Publish
                        </button>
                      )}

                      {review.status !== "HIDDEN" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleReviewModeration(
                              review.id,
                              "HIDDEN",
                            )
                          }
                          className="rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                        >
                          Hide
                        </button>
                      )}

                      {review.status !== "REJECTED" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleReviewModeration(
                              review.id,
                              "REJECTED",
                            )
                          }
                          className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {reviews.length === 0 && (
                <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-600">
                  No customer reviews submitted yet.
                </div>
              )}
            </div>
          )}

          {activeTab === "USERS" && (
            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
                <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-600">
                  <tr>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {users.map((user) => {
                    const isBusy =
                      busyId === `user-${user.id}`;
                    const isSelf =
                      currentAdminId === user.id;

                    return (
                      <tr key={user.id}>
                        <td className="px-4 py-3 font-medium text-gray-900">
                          #{user.id}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-900">
                            {user.name || "Unnamed"}
                          </div>
                          <div className="text-xs text-gray-500">
                            {user.email}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                            {user.role}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              user.isActive
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-red-100 text-red-800"
                            }`}
                          >
                            {user.isActive
                              ? "ACTIVE"
                              : "INACTIVE"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {isSelf ? (
                            <span className="text-xs font-medium text-gray-400">
                              Current Admin
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleToggleUser(
                                  user.id,
                                  !user.isActive,
                                )
                              }
                              className={`rounded-lg px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 ${
                                user.isActive
                                  ? "bg-red-600 hover:bg-red-700"
                                  : "bg-emerald-600 hover:bg-emerald-700"
                              }`}
                            >
                              {user.isActive
                                ? "Deactivate"
                                : "Activate"}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "AUDIT_LOGS" && (
            <div className="space-y-3">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-800">
                      {log.action} • {log.entity}
                      {log.entityId ? ` #${log.entityId}` : ""}
                    </span>
                    <span className="text-xs text-gray-500">
                      Admin ID: {log.userId ?? "System"}
                    </span>
                  </div>
                  {log.description && (
                    <p className="mt-2 text-sm text-gray-700">
                      {log.description}
                    </p>
                  )}
                </div>
              ))}

              {auditLogs.length === 0 && (
                <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-600">
                  No governance actions logged yet.
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default AdminDashboardPage;
