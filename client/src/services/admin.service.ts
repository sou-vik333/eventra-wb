import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5000/api/v1";

function getAuthHeaders() {
  const token = localStorage.getItem("token");

  if (!token) {
    throw new Error("Authentication token not found");
  }

  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

export type AdminOverviewStats = {
  totalUsers: number;
  totalVendors: number;
  pendingVendors: number;
  verifiedVendors: number;
  totalEvents: number;
  totalBookings: number;
  activeBookings: number;
  totalReviews: number;
  pendingReviews: number;
  totalRevenue: number;
};

export type AdminVendorItem = {
  id: number;
  userId: number;
  businessName: string;
  description: string | null;
  phone: string | null;
  email: string | null;
  status: "PENDING" | "ACTIVE" | "SUSPENDED" | "REJECTED";
  isVerified: boolean;
  ownerName: string | null;
  ownerEmail: string | null;
  averageRating: number;
  publishedReviewCount: number;
  totalBookings: number;
  createdAt?: string;
};

export type AdminReviewItem = {
  id: number;
  userId: number;
  vendorId: number;
  bookingId: number;
  rating: number;
  comment: string | null;
  status: "PENDING" | "PUBLISHED" | "HIDDEN" | "REJECTED";
  customerName: string;
  vendorName: string;
  createdAt?: string;
};

export type AdminUserItem = {
  id: number;
  email: string;
  username: string | null;
  name: string | null;
  phone: string | null;
  role: "CUSTOMER" | "VENDOR" | "ADMIN";
  isActive: boolean;
  createdAt?: string;
};

export type AdminAuditLogItem = {
  id: number;
  userId: number | null;
  action: string;
  entity: string;
  entityId: number | null;
  description: string | null;
  metadata: string | null;
  createdAt?: string;
};

export async function getAdminOverview() {
  const response = await axios.get(
    `${API_BASE_URL}/admin/overview`,
    {
      headers: getAuthHeaders(),
    },
  );

  return response.data;
}

export async function getAdminVendors() {
  const response = await axios.get(
    `${API_BASE_URL}/admin/vendors`,
    {
      headers: getAuthHeaders(),
    },
  );

  return response.data;
}

export async function updateAdminVendor(
  vendorId: number,
  data: {
    status?: "PENDING" | "ACTIVE" | "SUSPENDED" | "REJECTED";
    isVerified?: boolean;
    reason?: string;
  },
) {
  const response = await axios.patch(
    `${API_BASE_URL}/admin/vendors/${vendorId}`,
    data,
    {
      headers: getAuthHeaders(),
    },
  );

  return response.data;
}

export async function getAdminReviews() {
  const response = await axios.get(
    `${API_BASE_URL}/admin/reviews`,
    {
      headers: getAuthHeaders(),
    },
  );

  return response.data;
}

export async function moderateAdminReview(
  reviewId: number,
  data: {
    status: "PENDING" | "PUBLISHED" | "HIDDEN" | "REJECTED";
    reason?: string;
  },
) {
  const response = await axios.patch(
    `${API_BASE_URL}/admin/reviews/${reviewId}`,
    data,
    {
      headers: getAuthHeaders(),
    },
  );

  return response.data;
}

export async function getAdminUsers() {
  const response = await axios.get(
    `${API_BASE_URL}/admin/users`,
    {
      headers: getAuthHeaders(),
    },
  );

  return response.data;
}

export async function updateAdminUserStatus(
  userId: number,
  data: {
    isActive: boolean;
    reason?: string;
  },
) {
  const response = await axios.patch(
    `${API_BASE_URL}/admin/users/${userId}`,
    data,
    {
      headers: getAuthHeaders(),
    },
  );

  return response.data;
}

export async function getAdminAuditLogs() {
  const response = await axios.get(
    `${API_BASE_URL}/admin/audit-logs`,
    {
      headers: getAuthHeaders(),
    },
  );

  return response.data;
}