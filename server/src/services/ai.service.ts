import {
  Content,
  GoogleGenAI,
  Part,
  Type,
} from "@google/genai";
import {
  createAIConversation,
  createAIMessage,
  findAIConversationById,
  findUserAIConversations,
  replaceConversationRecommendations,
} from "../repositories/ai.repository.js";
import {
  aiDatabaseToolDeclarations,
  executeAIDatabaseTool,
} from "./ai.tools.js";
import type { GenerateEventPlanInput } from "../validators/ai.validator.js";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientOverloadError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  if (status === 503 || status === 429 || status === 500) {
    return true;
  }

  const msg =
    err instanceof Error ? err.message : String(err);
  return (
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("high demand") ||
    msg.includes("TIMEOUT")
  );
}

async function callGeminiWithTimeout(
  params: Omit<
    Parameters<typeof ai.models.generateContent>[0],
    "model"
  >,
  timeoutMs = 15000,
) {
  let lastError: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const requestPromise = ai.models.generateContent({
        ...params,
        model: "gemini-3.8-flash",
      });

      const timeoutPromise = new Promise<never>(
        (_, reject) =>
          setTimeout(
            () => reject(new Error("GEMINI_TIMEOUT")),
            timeoutMs,
          ),
      );

      return await Promise.race([
        requestPromise,
        timeoutPromise,
      ]);
    } catch (err) {
      lastError = err;
      if (!isTransientOverloadError(err)) {
        throw err;
      }
      if (attempt === 0) {
        await sleep(600);
      }
    }
  }

  throw lastError;
}

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    summary: {
      type: Type.STRING,
      description:
        "Clear, helpful West Bengal event plan summary tailored to the customer's request.",
    },
    estimatedTotalBudget: {
      type: Type.NUMBER,
      description:
        "Total estimated cost in INR based on recommended services/packages and budget breakdown.",
    },
    budgetBreakdown: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          allocatedAmount: { type: Type.NUMBER },
          notes: { type: Type.STRING },
        },
        required: [
          "category",
          "allocatedAmount",
          "notes",
        ],
      },
    },
    recommendedVendors: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          vendorId: { type: Type.INTEGER },
          vendorName: { type: Type.STRING },
          serviceId: {
            type: Type.INTEGER,
            nullable: true,
          },
          packageId: {
            type: Type.INTEGER,
            nullable: true,
          },
          itemName: { type: Type.STRING },
          estimatedPrice: { type: Type.NUMBER },
          score: { type: Type.NUMBER },
          reason: { type: Type.STRING },
        },
        required: [
          "vendorId",
          "vendorName",
          "itemName",
          "estimatedPrice",
          "score",
          "reason",
        ],
      },
    },
    checklistTasks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          daysBeforeEvent: { type: Type.INTEGER },
        },
        required: [
          "title",
          "description",
          "daysBeforeEvent",
        ],
      },
    },
  },
  required: [
    "summary",
    "estimatedTotalBudget",
    "budgetBreakdown",
    "recommendedVendors",
    "checklistTasks",
  ],
};

type PlannedVendorRecommendation = {
  vendorId: number;
  vendorName: string;
  serviceId?: number | null;
  packageId?: number | null;
  itemName: string;
  estimatedPrice: number;
  score: number;
  reason: string;
};

type GeneratedEventPlan = {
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

async function buildCatalogFallbackPlan(
  input: GenerateEventPlanInput,
): Promise<GeneratedEventPlan> {
  const [servicesRaw, packagesRaw] = await Promise.all([
    executeAIDatabaseTool("search_services_catalog", {
      limit: 6,
    }).catch(() => []),
    executeAIDatabaseTool("search_packages_catalog", {
      limit: 4,
    }).catch(() => []),
  ]);

  const services = Array.isArray(servicesRaw)
    ? (servicesRaw as Array<Record<string, unknown>>)
    : [];
  const packages = Array.isArray(packagesRaw)
    ? (packagesRaw as Array<Record<string, unknown>>)
    : [];

  const targetBudget =
    input.budget && input.budget > 0
      ? input.budget
      : 250000;
  const guests =
    input.guestCount && input.guestCount > 0
      ? input.guestCount
      : 150;
  const cityLabel = input.city || "Kolkata";
  const eventLabel = input.eventType
    ? input.eventType.replaceAll("_", " ")
    : "Celebration";

  const budgetBreakdown = [
    {
      category: "Traditional Bengali Catering & Feast",
      allocatedAmount: Math.round(targetBudget * 0.45),
      notes: `Estimated for ${guests} guests in ${cityLabel} including starters, main course (fish/mutton/veg), and Bengali sweets.`,
    },
    {
      category: "Venue & Mandap / Stage Decor",
      allocatedAmount: Math.round(targetBudget * 0.25),
      notes:
        "Floral stage backdrop, entrance gate lighting, and guest seating setup.",
    },
    {
      category: "Photography & Videography",
      allocatedAmount: Math.round(targetBudget * 0.15),
      notes:
        "Candid photography, traditional ritual coverage, and edited highlight reel.",
    },
    {
      category: "Sound, Hospitality & Contingency",
      allocatedAmount: Math.round(targetBudget * 0.15),
      notes:
        "Ambient sound system, welcome kits, and buffer for last-minute guest additions.",
    },
  ];

  const recommendedVendors: PlannedVendorRecommendation[] =
    [];

  for (const pkg of packages.slice(0, 2)) {
    const vendorId = Number(pkg.vendorId ?? 0);
    const packageId = Number(pkg.packageId ?? pkg.id ?? 0);
    const locations = Array.isArray(pkg.locations)
      ? (pkg.locations as Array<{
          city?: string | null;
          district?: string;
        }>)
      : [];
    const locLabel =
      locations[0]?.city ??
      locations[0]?.district ??
      cityLabel;

    if (vendorId > 0 && packageId > 0) {
      recommendedVendors.push({
        vendorId,
        vendorName: String(
          pkg.vendorName ?? `Vendor #${vendorId}`,
        ),
        packageId,
        serviceId: null,
        itemName: String(
          pkg.packageName ?? pkg.name ?? "Event Package",
        ),
        estimatedPrice: Number(pkg.price ?? 0),
        score: 91,
        reason: `Curated package in ${locLabel} matching your ${eventLabel.toLowerCase()} requirements.`,
      });
    }
  }

  for (const svc of services.slice(0, 4)) {
    const vendorId = Number(svc.vendorId ?? 0);
    const serviceId = Number(svc.serviceId ?? svc.id ?? 0);
    const locations = Array.isArray(svc.locations)
      ? (svc.locations as Array<{
          city?: string | null;
          district?: string;
        }>)
      : [];
    const locLabel =
      locations[0]?.city ??
      locations[0]?.district ??
      cityLabel;

    if (vendorId > 0 && serviceId > 0) {
      recommendedVendors.push({
        vendorId,
        vendorName: String(
          svc.vendorName ?? `Vendor #${vendorId}`,
        ),
        serviceId,
        packageId: null,
        itemName: String(
          svc.serviceName ?? svc.name ?? "Event Service",
        ),
        estimatedPrice: Number(svc.basePrice ?? 0),
        score: 88,
        reason: `Verified ${String(svc.category ?? "event")} specialist serving ${locLabel}.`,
      });
    }
  }

  const checklistTasks = [
    {
      title: `Finalize Venue & Guest List (${guests} Guests)`,
      description: `Confirm hall capacity, parking, and catering counter layout in ${cityLabel}.`,
      daysBeforeEvent: 45,
    },
    {
      title: "Confirm Catering Menu & Tasting Session",
      description:
        "Lock final per-plate count, vegetarian/non-vegetarian split, and traditional sweets menu.",
      daysBeforeEvent: 30,
    },
    {
      title: "Book Decor Theme & Photography Team",
      description:
        "Share floral color palette, stage dimensions, and key ritual timings with vendors.",
      daysBeforeEvent: 21,
    },
    {
      title: "Final Vendor Payment & Timeline Walkthrough",
      description:
        "Reconfirm arrival times, power backup, and entry logistics 48 hours prior.",
      daysBeforeEvent: 3,
    },
  ];

  return {
    summary:
      `Here is a tailored ${eventLabel} plan for ${guests} guests in ${cityLabel} within your ₹${targetBudget.toLocaleString("en-IN")} target budget. ` +
      `We allocated 45% toward Bengali catering, 25% for venue and floral decor, 15% for photography, and 15% for hospitality and contingency, matched with active vendors from the Eventra WB catalog.`,
    estimatedTotalBudget: targetBudget,
    budgetBreakdown,
    recommendedVendors,
    checklistTasks,
  };
}

export async function generateAIEventPlan(
  userId: number,
  input: GenerateEventPlanInput,
) {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  let conversationId = input.conversationId;

  if (conversationId) {
    const existing = await findAIConversationById(
      conversationId,
      userId,
    );

    if (!existing) {
      throw new Error("CONVERSATION_NOT_FOUND");
    }
  } else {
    const title = input.message.slice(0, 80);
    const created = await createAIConversation(
      userId,
      title,
    );
    conversationId = created.id;
  }

  await createAIMessage(
    conversationId,
    "USER",
    input.message,
  );

  const existingConversation = await findAIConversationById(
    conversationId,
    userId,
  );

  const contextLines = [
    input.eventType ? `Event Type: ${input.eventType}` : null,
    input.city ? `City: ${input.city}` : null,
    input.district ? `District: ${input.district}` : null,
    input.guestCount ? `Guest Count: ${input.guestCount}` : null,
    input.budget ? `Target Budget (INR): ${input.budget}` : null,
    input.eventDate ? `Event Date: ${input.eventDate}` : null,
  ].filter(Boolean);

  const historyContents: Content[] = (
    existingConversation?.messages ?? []
  )
    .slice(0, -1)
    .map((msg) => ({
      role: msg.role === "USER" ? "user" : "model",
      parts: [{ text: msg.content }],
    }));

  const userPrompt =
    contextLines.length > 0
      ? `${input.message}\n\nEvent Details:\n${contextLines.join("\n")}`
      : input.message;

  const contents: Content[] = [
    ...historyContents,
    {
      role: "user",
      parts: [{ text: userPrompt }],
    },
  ];

  const systemInstruction =
    "You are Eventra WB's AI Event Planner for West Bengal, India. " +
    "Always call search_services_catalog and/or search_packages_catalog first to inspect real active vendors, services, and packages in the database before recommending anything. " +
    "Only recommend vendorId, serviceId, and packageId values returned by those tools. Never invent fake vendor IDs or service IDs. " +
    "If the database has limited matches for a city, query broadly without city filters to show available West Bengal vendors and mention it clearly in your summary. " +
    "Provide practical Bengali cultural context when relevant (such as Ashirbaad, Biye, Bou Bhaat, Annaprashan, Durga Puja, Adda, or traditional catering) and realistic INR budget allocations.";

  let parsedPlan: GeneratedEventPlan;

  try {
    for (let step = 0; step < 3; step++) {
      const toolResponse = await callGeminiWithTimeout({
        contents,
        config: {
          systemInstruction,
          tools: [
            {
              functionDeclarations: aiDatabaseToolDeclarations,
            },
          ],
        },
      });

      const candidateContent =
        toolResponse.candidates?.[0]?.content;
      const functionCalls =
        toolResponse.functionCalls ?? [];

      if (functionCalls.length === 0) {
        break;
      }

      if (candidateContent) {
        contents.push(candidateContent);
      }

      const functionResponseParts: Part[] = [];

      for (const call of functionCalls) {
        if (!call.name) {
          continue;
        }

        const args =
          (call.args as Record<string, unknown>) ?? {};
        const result = await executeAIDatabaseTool(
          call.name,
          args,
        );

        functionResponseParts.push({
          functionResponse: {
            name: call.name,
            response: {
              results: result,
            },
          },
        });
      }

      contents.push({
        role: "user",
        parts: functionResponseParts,
      });
    }

    const finalResponse = await callGeminiWithTimeout({
      contents,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema,
      },
    });

    const rawText = finalResponse.text ?? "{}";
    parsedPlan = JSON.parse(rawText) as GeneratedEventPlan;
  } catch (err) {
    if (!isTransientOverloadError(err)) {
      throw err;
    }
    parsedPlan = await buildCatalogFallbackPlan(input);
  }

  await createAIMessage(
    conversationId,
    "ASSISTANT",
    parsedPlan.summary,
  );

  const validRecommendations = (
    parsedPlan.recommendedVendors ?? []
  )
    .filter(
      (item) =>
        typeof item.vendorId === "number" &&
        item.vendorId > 0,
    )
    .map((item) => ({
      conversationId,
      vendorId: item.vendorId,
      serviceId:
        typeof item.serviceId === "number" &&
        item.serviceId > 0
          ? item.serviceId
          : null,
      score:
        typeof item.score === "number" ? item.score : 85,
      reason: item.reason ?? item.itemName,
    }));

  const savedRecommendations =
    await replaceConversationRecommendations(
      conversationId,
      validRecommendations,
    );

  const fullConversation = await findAIConversationById(
    conversationId,
    userId,
  );

  return {
    conversationId,
    plan: parsedPlan,
    savedRecommendations,
    conversation: fullConversation,
  };
}

export async function getUserAIPlans(userId: number) {
  return findUserAIConversations(userId);
}

export async function getUserAIPlanById(
  conversationId: number,
  userId: number,
) {
  const conversation = await findAIConversationById(
    conversationId,
    userId,
  );

  if (!conversation) {
    throw new Error("CONVERSATION_NOT_FOUND");
  }

  return conversation;
}
