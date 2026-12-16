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

export type GenerateEventPlanPayload = {
  message: string;
  conversationId?: number;
  eventType?: string;
  city?: string;
  district?: string;
  guestCount?: number;
  budget?: number;
  eventDate?: string;
};

export type PlannedVendorRecommendation = {
  vendorId: number;
  vendorName: string;
  serviceId?: number | null;
  packageId?: number | null;
  itemName: string;
  estimatedPrice: number;
  score: number;
  reason: string;
};

export type GeneratedEventPlan = {
  summary: string;
  estimatedTotalBudget: number;
  budgetBreakdown: Array<{
    category: string;
    allocatedAmount: number;
    notes: string;
  }>;
  recommendedVendors: PlannedVendorRecommendation[];
  checklistTasks: Array<{
    title: string;
    description: string;
    daysBeforeEvent: number;
  }>;
};

export type AIConversationSummary = {
  id: number;
  userId: number;
  title: string;
  createdAt?: string;
  messages: Array<{
    id: number;
    conversationId: number;
    role: "USER" | "ASSISTANT" | "SYSTEM";
    content: string;
  }>;
  recommendations: Array<{
    id: number;
    conversationId: number;
    vendorId: number;
    serviceId?: number | null;
    score?: string | null;
    reason?: string | null;
    vendor?: {
      id: number;
      businessName: string;
      isVerified: boolean;
    } | null;
    service?: {
      id: number;
      name: string;
      basePrice: string;
    } | null;
  }>;
};

export async function generateAIEventPlan(
  data: GenerateEventPlanPayload,
) {
  const response = await axios.post(
    `${API_BASE_URL}/ai/plan-event`,
    data,
    {
      headers: getAuthHeaders(),
    },
  );

  return response.data;
}

export async function getMyAIConversations() {
  const response = await axios.get(
    `${API_BASE_URL}/ai/conversations`,
    {
      headers: getAuthHeaders(),
    },
  );

  return response.data;
}

export async function getAIConversationById(
  conversationId: number,
) {
  const response = await axios.get(
    `${API_BASE_URL}/ai/conversations/${conversationId}`,
    {
      headers: getAuthHeaders(),
    },
  );

  return response.data;
}