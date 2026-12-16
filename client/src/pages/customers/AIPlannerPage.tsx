import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  type AIConversationSummary,
  type GeneratedEventPlan,
  generateAIEventPlan,
  getAIConversationById,
  getMyAIConversations,
} from "../../services/ai.service";
import { getMyEvents } from "../../services/event.service";
import { createEventTask } from "../../services/event-task.service";
import { createBooking } from "../../services/booking.service";

const EVENT_TYPES = [
  { label: "Bengali Wedding (Biye)", value: "WEDDING" },
  { label: "Reception (Bou Bhaat)", value: "RECEPTION" },
  { label: "Ashirbaad / Engagement", value: "ENGAGEMENT" },
  { label: "Annaprashan (Rice Ceremony)", value: "ANNAPRASHAN" },
  { label: "Birthday Celebration", value: "BIRTHDAY" },
  { label: "Anniversary Party", value: "ANNIVERSARY" },
  { label: "Baby Shower (Saadh)", value: "BABY_SHOWER" },
  { label: "Housewarming (Griha Pravesh)", value: "HOUSEWARMING" },
  { label: "Corporate Event", value: "CORPORATE" },
  { label: "Cultural / Puja Event", value: "CULTURAL" },
  { label: "Other Celebration", value: "OTHER" },
];

const WEST_BENGAL_CITIES = [
  "Kolkata",
  "Howrah",
  "Bidhannagar (Salt Lake)",
  "New Town",
  "Siliguri",
  "Durgapur",
  "Asansol",
  "Kalyani",
  "Barasat",
  "Burdwan",
];

type CustomerEventOption = {
  id: number;
  name: string;
  eventDate?: string | null;
};

function formatINR(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function computeTaskDueDate(
  targetEventDate: string | null | undefined,
  daysBeforeEvent: number,
) {
  if (!targetEventDate) {
    return undefined;
  }

  const base = new Date(targetEventDate);
  if (Number.isNaN(base.getTime())) {
    return undefined;
  }

  const due = new Date(base);
  due.setDate(due.getDate() - daysBeforeEvent);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (due < today) {
    return today.toISOString();
  }

  return due.toISOString();
}

function AIPlannerPage() {
  const [searchParams] = useSearchParams();
  const preselectedEventId =
    searchParams.get("eventId") ?? "";

  const [message, setMessage] = useState("");
  const [eventType, setEventType] = useState(
    EVENT_TYPES[0].value,
  );
  const [city, setCity] = useState("Kolkata");
  const [guestCount, setGuestCount] = useState("150");
  const [budget, setBudget] = useState("250000");
  const [eventDate, setEventDate] = useState("");

  const [conversationId, setConversationId] = useState<
    number | undefined
  >(undefined);
  const [conversations, setConversations] = useState<
    AIConversationSummary[]
  >([]);
  const [activeConversation, setActiveConversation] =
    useState<AIConversationSummary | null>(null);
  const [plan, setPlan] =
    useState<GeneratedEventPlan | null>(null);

  const [events, setEvents] = useState<
    CustomerEventOption[]
  >([]);
  const [selectedEventId, setSelectedEventId] =
    useState<string>(preselectedEventId);
  const [savingTasks, setSavingTasks] = useState(false);
  const [savedTaskIndices, setSavedTaskIndices] = useState<
    number[]
  >([]);
  const [taskSaveMessage, setTaskSaveMessage] =
    useState("");
  const [taskSaveError, setTaskSaveError] = useState("");

  const [selectedVendorIndices, setSelectedVendorIndices] =
    useState<number[]>([]);
  const [bookedVendorIndices, setBookedVendorIndices] =
    useState<number[]>([]);
  const [bookingCartLoading, setBookingCartLoading] =
    useState(false);
  const [bookingCartMessage, setBookingCartMessage] =
    useState("");
  const [bookingCartError, setBookingCartError] =
    useState("");

  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] =
    useState(true);
  const [error, setError] = useState("");

  async function refreshConversations() {
    try {
      const res = await getMyAIConversations();
      const list: AIConversationSummary[] =
        res?.data?.conversations ?? [];
      setConversations(list);
    } catch {
      setConversations([]);
    }
  }

  useEffect(() => {
    let active = true;

    async function fetchInitialData() {
      try {
        const [convRes, eventsRes] = await Promise.all([
          getMyAIConversations().catch(() => null),
          getMyEvents().catch(() => null),
        ]);

        if (!active) {
          return;
        }

        const list: AIConversationSummary[] =
          convRes?.data?.conversations ?? [];
        setConversations(list);

        const rawEvents =
          eventsRes?.data?.events ??
          eventsRes?.data ??
          [];
        const eventList: CustomerEventOption[] =
          Array.isArray(rawEvents) ? rawEvents : [];
        setEvents(eventList);

        if (eventList.length > 0) {
          const hasPreselected =
            preselectedEventId &&
            eventList.some(
              (ev) =>
                String(ev.id) === preselectedEventId,
            );
          setSelectedEventId(
            hasPreselected
              ? preselectedEventId
              : String(eventList[0].id),
          );
        }
      } finally {
        if (active) {
          setHistoryLoading(false);
        }
      }
    }

    fetchInitialData();

    return () => {
      active = false;
    };
  }, [preselectedEventId]);

  const selectedCartTotal = useMemo(() => {
    if (!plan) {
      return 0;
    }

    return selectedVendorIndices.reduce((sum, idx) => {
      const rec = plan.recommendedVendors[idx];
      return sum + (rec ? Number(rec.estimatedPrice) : 0);
    }, 0);
  }, [plan, selectedVendorIndices]);

  async function handleSelectConversation(id: number) {
    try {
      setError("");
      setLoading(true);
      const res = await getAIConversationById(id);
      const conv: AIConversationSummary | null =
        res?.data?.conversation ?? null;
      if (conv) {
        setConversationId(conv.id);
        setActiveConversation(conv);
        setPlan(null);
        setSavedTaskIndices([]);
        setTaskSaveMessage("");
        setTaskSaveError("");
        setSelectedVendorIndices([]);
        setBookedVendorIndices([]);
        setBookingCartMessage("");
        setBookingCartError("");
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Failed to load conversation";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  function handleStartNewPlan() {
    setConversationId(undefined);
    setActiveConversation(null);
    setPlan(null);
    setMessage("");
    setError("");
    setSavedTaskIndices([]);
    setTaskSaveMessage("");
    setTaskSaveError("");
    setSelectedVendorIndices([]);
    setBookedVendorIndices([]);
    setBookingCartMessage("");
    setBookingCartError("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const trimmed = message.trim();
    if (!trimmed) {
      setError("Describe your event requirements first.");
      return;
    }

    try {
      setLoading(true);
      setError("");
      setSavedTaskIndices([]);
      setTaskSaveMessage("");
      setTaskSaveError("");
      setSelectedVendorIndices([]);
      setBookedVendorIndices([]);
      setBookingCartMessage("");
      setBookingCartError("");

      const parsedGuests = Number(guestCount);
      const parsedBudget = Number(budget);

      const response = await generateAIEventPlan({
        message: trimmed,
        conversationId,
        eventType: eventType || undefined,
        city: city || undefined,
        guestCount:
          Number.isFinite(parsedGuests) && parsedGuests > 0
            ? parsedGuests
            : undefined,
        budget:
          Number.isFinite(parsedBudget) && parsedBudget > 0
            ? parsedBudget
            : undefined,
        eventDate: eventDate || undefined,
      });

      const data = response?.data;
      if (data?.conversationId) {
        setConversationId(data.conversationId);
      }
      if (data?.plan) {
        setPlan(data.plan);
      }
      if (data?.conversation) {
        setActiveConversation(data.conversation);
      }

      setMessage("");
      await refreshConversations();
    } catch (err: unknown) {
      const axiosMsg = (
        err as {
          response?: { data?: { message?: string } };
        }
      )?.response?.data?.message;

      setError(
        axiosMsg ||
          (err instanceof Error
            ? err.message
            : "Failed to generate AI event plan"),
      );
    } finally {
      setLoading(false);
    }
  }

  function toggleVendorSelection(idx: number) {
    if (bookedVendorIndices.includes(idx)) {
      return;
    }
    setBookingCartError("");
    setBookingCartMessage("");
    setSelectedVendorIndices((prev) =>
      prev.includes(idx)
        ? prev.filter((item) => item !== idx)
        : [...prev, idx],
    );
  }

  async function handleBatchBookSelectedVendors() {
    if (!plan || selectedVendorIndices.length === 0) {
      return;
    }

    const eventIdNum = Number(selectedEventId);
    if (!Number.isInteger(eventIdNum) || eventIdNum <= 0) {
      setBookingCartError("Select an event first.");
      return;
    }

    const targetEvent = events.find(
      (ev) => ev.id === eventIdNum,
    );

    const effectiveDate =
      targetEvent?.eventDate ?? eventDate ?? undefined;

    try {
      setBookingCartLoading(true);
      setBookingCartError("");
      setBookingCartMessage("");

      const newlyBooked: number[] = [];

      for (const idx of selectedVendorIndices) {
        if (bookedVendorIndices.includes(idx)) {
          continue;
        }

        const rec = plan.recommendedVendors[idx];
        if (!rec || (!rec.serviceId && !rec.packageId)) {
          continue;
        }

             await createBooking({
          eventId: eventIdNum,
          vendorId: rec.vendorId,
          ...(rec.packageId
            ? { packageId: rec.packageId }
            : { serviceId: rec.serviceId ?? undefined }),
          ...(effectiveDate
            ? { eventDate: effectiveDate }
            : {}),
          quantity: 1,
          notes: `Booked via Eventra WB AI Planner (${rec.itemName})`,
        });


        newlyBooked.push(idx);
      }

      setBookedVendorIndices((prev) => [
        ...prev,
        ...newlyBooked,
      ]);
      setSelectedVendorIndices([]);
      setBookingCartMessage(
        `Created ${newlyBooked.length} booking request${newlyBooked.length === 1 ? "" : "s"} for ${targetEvent?.name ?? "your event"}.`,
      );
    } catch (err: unknown) {
      const axiosMsg = (
        err as {
          response?: { data?: { message?: string } };
        }
      )?.response?.data?.message;

      setBookingCartError(
        axiosMsg ||
          (err instanceof Error
            ? err.message
            : "Failed to create selected bookings."),
      );
    } finally {
      setBookingCartLoading(false);
    }
  }

  async function handleSaveSingleTask(idx: number) {
    if (!plan) {
      return;
    }

    const eventIdNum = Number(selectedEventId);
    if (!Number.isInteger(eventIdNum) || eventIdNum <= 0) {
      setTaskSaveError("Select an event first.");
      return;
    }

    const task = plan.checklistTasks[idx];
    if (!task) {
      return;
    }

    const targetEvent = events.find(
      (ev) => ev.id === eventIdNum,
    );

    try {
      setSavingTasks(true);
      setTaskSaveError("");
      setTaskSaveMessage("");

      await createEventTask({
        eventId: eventIdNum,
        title: task.title,
        description: task.description,
        dueDate: computeTaskDueDate(
          targetEvent?.eventDate ?? eventDate,
          task.daysBeforeEvent,
        ),
      });

      setSavedTaskIndices((prev) =>
        prev.includes(idx) ? prev : [...prev, idx],
      );
      setTaskSaveMessage(
        `Saved "${task.title}" to ${targetEvent?.name ?? "your event"}.`,
      );
    } catch (err: unknown) {
      const axiosMsg = (
        err as {
          response?: { data?: { message?: string } };
        }
      )?.response?.data?.message;
      setTaskSaveError(
        axiosMsg || "Failed to save task to event.",
      );
    } finally {
      setSavingTasks(false);
    }
  }

  async function handleSaveAllTasks() {
    if (!plan || plan.checklistTasks.length === 0) {
      return;
    }

    const eventIdNum = Number(selectedEventId);
    if (!Number.isInteger(eventIdNum) || eventIdNum <= 0) {
      setTaskSaveError("Select an event first.");
      return;
    }

    const targetEvent = events.find(
      (ev) => ev.id === eventIdNum,
    );

    try {
      setSavingTasks(true);
      setTaskSaveError("");
      setTaskSaveMessage("");

      const newlySaved: number[] = [];

      for (
        let idx = 0;
        idx < plan.checklistTasks.length;
        idx++
      ) {
        if (savedTaskIndices.includes(idx)) {
          continue;
        }

        const task = plan.checklistTasks[idx];
        await createEventTask({
          eventId: eventIdNum,
          title: task.title,
          description: task.description,
          dueDate: computeTaskDueDate(
            targetEvent?.eventDate ?? eventDate,
            task.daysBeforeEvent,
          ),
        });
        newlySaved.push(idx);
      }

      setSavedTaskIndices((prev) => [
        ...prev,
        ...newlySaved,
      ]);
      setTaskSaveMessage(
        `Saved ${newlySaved.length} checklist tasks to ${targetEvent?.name ?? "your event"}.`,
      );
    } catch (err: unknown) {
      const axiosMsg = (
        err as {
          response?: { data?: { message?: string } };
        }
      )?.response?.data?.message;
      setTaskSaveError(
        axiosMsg || "Failed to save checklist tasks.",
      );
    } finally {
      setSavingTasks(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
            Eventra WB AI Concierge
          </span>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            AI Event Planner
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Plan weddings, Annaprashan, corporate events,
            and celebrations across West Bengal with live
            vendor matching and INR budget breakdowns.
          </p>
        </div>

        <button
          type="button"
          onClick={handleStartNewPlan}
          className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          + New Event Plan
        </button>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Saved AI Plans
            </h2>

            {historyLoading ? (
              <p className="mt-4 text-sm text-slate-500">
                Loading history...
              </p>
            ) : conversations.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No saved AI plans yet. Start your first
                plan on the right.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {conversations.map((conv) => {
                  const isSelected =
                    conv.id === conversationId;
                  return (
                    <li key={conv.id}>
                      <button
                        type="button"
                        onClick={() =>
                          handleSelectConversation(conv.id)
                        }
                        className={`w-full rounded-lg px-3 py-2.5 text-left text-sm transition ${
                          isSelected
                            ? "bg-amber-50 font-semibold text-amber-900 ring-1 ring-amber-300"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <p className="truncate">
                          {conv.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {conv.recommendations.length}{" "}
                          vendor matches
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        <main className="space-y-6 lg:col-span-9">
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Event Type
                </label>
                <select
                  value={eventType}
                  onChange={(e) =>
                    setEventType(e.target.value)
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
                >
                  {EVENT_TYPES.map((type) => (
                    <option
                      key={type.value}
                      value={type.value}
                    >
                      {type.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  City / Hub
                </label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
                >
                  {WEST_BENGAL_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Event Date
                </label>
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) =>
                    setEventDate(e.target.value)
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Estimated Guests
                </label>
                <input
                  type="number"
                  min={1}
                  value={guestCount}
                  onChange={(e) =>
                    setGuestCount(e.target.value)
                  }
                  placeholder="150"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Target Budget (INR)
                </label>
                <input
                  type="number"
                  min={1000}
                  step={1000}
                  value={budget}
                  onChange={(e) =>
                    setBudget(e.target.value)
                  }
                  placeholder="250000"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                {conversationId
                  ? "Refine Your Event Plan"
                  : "Describe Your Vision & Requirements"}
              </label>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="e.g., Looking for traditional Bengali catering with fish fry, mutton kosha, floral mandap decor, and candid photography in South Kolkata..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
              />
            </div>

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="mt-4 flex items-center justify-end gap-3">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center rounded-lg bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading
                  ? "Analyzing Vendors & Building Plan..."
                  : conversationId
                    ? "Update Plan with AI"
                    : "Generate AI Event Plan"}
              </button>
            </div>
          </form>

          {activeConversation &&
            activeConversation.messages.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-base font-bold text-slate-900">
                  Planner Conversation
                </h2>
                <div className="mt-4 space-y-3">
                  {activeConversation.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-lg px-4 py-3 text-sm ${
                        msg.role === "USER"
                          ? "ml-8 bg-slate-100 text-slate-800"
                          : "mr-8 border border-amber-200 bg-amber-50/70 text-slate-900"
                      }`}
                    >
                      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {msg.role === "USER"
                          ? "You"
                          : "Eventra AI"}
                      </p>
                      <p className="whitespace-pre-line leading-relaxed">
                        {msg.content}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

          {plan && (
            <>
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <h2 className="text-lg font-bold text-slate-900">
                    Recommended Budget Allocation
                  </h2>
                  <span className="rounded-lg bg-emerald-50 px-3 py-1.5 text-sm font-bold text-emerald-800">
                    Estimated Total:{" "}
                    {formatINR(plan.estimatedTotalBudget)}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {plan.budgetBreakdown.map((item, idx) => (
                    <div
                      key={`${item.category}-${idx}`}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">
                          {item.category}
                        </span>
                        <span className="font-bold text-amber-700">
                          {formatINR(item.allocatedAmount)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                        {item.notes}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Matched West Bengal Vendors & Packages
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Select multiple recommendations to
                      book them together into your event.
                    </p>
                  </div>

                  {plan.recommendedVendors.length > 0 &&
                    events.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={selectedEventId}
                          onChange={(e) => {
                            setSelectedEventId(
                              e.target.value,
                            );
                            setBookedVendorIndices([]);
                            setBookingCartMessage("");
                            setBookingCartError("");
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-amber-500 focus:outline-none"
                        >
                          {events.map((ev) => (
                            <option
                              key={ev.id}
                              value={String(ev.id)}
                            >
                              {ev.name}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={
                            bookingCartLoading ||
                            selectedVendorIndices.length ===
                              0
                          }
                          onClick={() =>
                            void handleBatchBookSelectedVendors()
                          }
                          className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {bookingCartLoading
                            ? "Booking Selected..."
                            : selectedVendorIndices.length >
                                0
                              ? `Book Selected (${selectedVendorIndices.length}) • ${formatINR(selectedCartTotal)}`
                              : "Select Vendors to Book"}
                        </button>
                      </div>
                    )}
                </div>

                {bookingCartMessage && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
                    <span>{bookingCartMessage}</span>
                    <Link
                      to="/bookings"
                      className="font-semibold underline"
                    >
                      View My Bookings →
                    </Link>
                  </div>
                )}

                {bookingCartError && (
                  <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
                    {bookingCartError}
                  </div>
                )}

                {plan.recommendedVendors.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-600">
                    No direct catalog matches found for this
                    filter. Try broadening your city or
                    budget.
                  </p>
                ) : (
                  <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                    {plan.recommendedVendors.map(
                      (rec, idx) => {
                        const isBookable = Boolean(
                          rec.serviceId || rec.packageId,
                        );
                        const isChecked =
                          selectedVendorIndices.includes(
                            idx,
                          );
                        const isBooked =
                          bookedVendorIndices.includes(idx);

                        return (
                          <div
                            key={`${rec.vendorId}-${rec.serviceId ?? rec.packageId ?? idx}`}
                            className={`flex flex-col justify-between rounded-xl border p-4 shadow-sm transition ${
                              isBooked
                                ? "border-emerald-300 bg-emerald-50/40"
                                : isChecked
                                  ? "border-amber-400 bg-amber-50/40"
                                  : "border-slate-200"
                            }`}
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-2.5">
                                  {isBookable && (
                                    <input
                                      type="checkbox"
                                      checked={
                                        isChecked || isBooked
                                      }
                                      disabled={isBooked}
                                      onChange={() =>
                                        toggleVendorSelection(
                                          idx,
                                        )
                                      }
                                      className="mt-1 h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                                    />
                                  )}
                                  <div>
                                    <span className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                                      {rec.vendorName}
                                    </span>
                                    <h3 className="mt-0.5 text-base font-bold text-slate-900">
                                      {rec.itemName}
                                    </h3>
                                  </div>
                                </div>
                                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                                  {rec.score}% Match
                                </span>
                              </div>

                              <p className="mt-2 text-sm font-semibold text-slate-800">
                                {formatINR(
                                  rec.estimatedPrice,
                                )}
                              </p>

                              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                                {rec.reason}
                              </p>
                            </div>

                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                              <div className="flex flex-wrap gap-2">
                                <Link
                                  to={`/vendors/${rec.vendorId}`}
                                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  View Vendor
                                </Link>

                                {rec.packageId ? (
                                  <Link
                                    to={`/packages/${rec.packageId}`}
                                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                                  >
                                    View & Book Package
                                  </Link>
                                ) : rec.serviceId ? (
                                  <Link
                                    to={`/bookings/create?vendorId=${rec.vendorId}&serviceId=${rec.serviceId}`}
                                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                                  >
                                    Book Service
                                  </Link>
                                ) : null}
                              </div>

                              {isBooked && (
                                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                                  Booked
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      },
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Suggested Preparation Timeline
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Add these tasks directly to one of
                      your events.
                    </p>
                  </div>

                  {events.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedEventId}
                        onChange={(e) => {
                          setSelectedEventId(
                            e.target.value,
                          );
                          setSavedTaskIndices([]);
                          setTaskSaveMessage("");
                          setTaskSaveError("");
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-amber-500 focus:outline-none"
                      >
                        {events.map((ev) => (
                          <option
                            key={ev.id}
                            value={String(ev.id)}
                          >
                            {ev.name}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={
                          savingTasks ||
                          savedTaskIndices.length ===
                            plan.checklistTasks.length
                        }
                        onClick={handleSaveAllTasks}
                        className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {savingTasks
                          ? "Saving..."
                          : savedTaskIndices.length ===
                              plan.checklistTasks.length
                            ? "All Tasks Saved"
                            : "Save All to Event"}
                      </button>

                      {selectedEventId && (
                        <Link
                          to={`/events/${selectedEventId}`}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Open Event
                        </Link>
                      )}
                    </div>
                  ) : (
                    <Link
                      to="/events/create"
                      className="inline-flex items-center rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                    >
                      + Create Event First
                    </Link>
                  )}
                </div>

                {taskSaveMessage && (
                  <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
                    {taskSaveMessage}
                  </div>
                )}

                {taskSaveError && (
                  <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
                    {taskSaveError}
                  </div>
                )}

                <div className="mt-4 space-y-3">
                  {plan.checklistTasks.map((task, idx) => {
                    const isSaved =
                      savedTaskIndices.includes(idx);
                    return (
                      <div
                        key={`${task.title}-${idx}`}
                        className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 p-3.5 sm:flex-row sm:items-center"
                      >
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            {task.title}
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-600">
                            {task.description}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                            {task.daysBeforeEvent} days before
                          </span>

                          {events.length > 0 && (
                            <button
                              type="button"
                              disabled={
                                savingTasks || isSaved
                              }
                              onClick={() =>
                                handleSaveSingleTask(idx)
                              }
                              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                                isSaved
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                              }`}
                            >
                              {isSaved
                                ? "Saved"
                                : "+ Add Task"}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {!plan &&
            activeConversation &&
            activeConversation.recommendations.length >
              0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Saved Vendor Recommendations
                </h2>
                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  {activeConversation.recommendations.map(
                    (rec) => (
                      <div
                        key={rec.id}
                        className="rounded-xl border border-slate-200 p-4"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-slate-900">
                            {rec.vendor?.businessName ??
                              `Vendor #${rec.vendorId}`}
                          </span>
                          {rec.score && (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                              {rec.score}% Match
                            </span>
                          )}
                        </div>
                        {rec.service && (
                          <p className="mt-1 text-xs font-semibold text-amber-700">
                            {rec.service.name} —{" "}
                            {formatINR(
                              Number(rec.service.basePrice),
                            )}
                          </p>
                        )}
                        {rec.reason && (
                          <p className="mt-2 text-xs text-slate-600">
                            {rec.reason}
                          </p>
                        )}
                        <div className="mt-3 flex gap-2">
                          <Link
                            to={`/vendors/${rec.vendorId}`}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            View Vendor
                          </Link>
                          {rec.serviceId && (
                            <Link
                              to={`/bookings/create?vendorId=${rec.vendorId}&serviceId=${rec.serviceId}`}
                              className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                            >
                              Book Service
                            </Link>
                          )}
                        </div>
                      </div>
                    ),
                  )}
                </div>
              </div>
            )}
        </main>
      </div>
    </div>
  );
}

export default AIPlannerPage;
