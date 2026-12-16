import { db } from "../prisma/db.js";

const AIConversation = db.orm.public.AIConversation;
const AIMessage = db.orm.public.AIMessage;
const AIRecommendation = db.orm.public.AIRecommendation;
const Service = db.orm.public.Service;
const ServiceCategory = db.orm.public.ServiceCategory;
const Package = db.orm.public.Package;
const PackageService = db.orm.public.PackageService;
const Vendor = db.orm.public.Vendor;
const VendorLocation = db.orm.public.VendorLocation;
const Location = db.orm.public.Location;
const Review = db.orm.public.Review;

export type CreateAIRecommendationInput = {
  conversationId: number;
  vendorId: number;
  serviceId?: number | null;
  score?: number | null;
  reason?: string | null;
};

export async function createAIConversation(
  userId: number,
  title: string,
) {
  return AIConversation.create({
    userId,
    title,
  });
}

export async function findAIConversationById(
  id: number,
  userId: number,
) {
  const conversation = await AIConversation.first({
    id,
    userId,
  });

  if (!conversation) {
    return null;
  }

  const [messages, recommendations] = await Promise.all([
    AIMessage.where({ conversationId: conversation.id }).all(),
    AIRecommendation.where({ conversationId: conversation.id }).all(),
  ]);

  const enrichedRecommendations = await Promise.all(
    recommendations.map(async (rec) => {
      const [vendor, service] = await Promise.all([
        Vendor.first({ id: rec.vendorId }),
        rec.serviceId != null
          ? Service.first({ id: rec.serviceId })
          : Promise.resolve(null),
      ]);

      return {
        ...rec,
        vendor,
        service,
      };
    }),
  );

  return {
    ...conversation,
    messages,
    recommendations: enrichedRecommendations,
  };
}

export async function findUserAIConversations(
  userId: number,
) {
  const conversations = await AIConversation.where({
    userId,
  }).all();

  const sorted = [...conversations].sort(
    (a, b) => b.id - a.id,
  );

  return Promise.all(
    sorted.map(async (conversation) => {
      const [messages, recommendations] = await Promise.all([
        AIMessage.where({ conversationId: conversation.id }).all(),
        AIRecommendation.where({ conversationId: conversation.id }).all(),
      ]);

      const enrichedRecommendations = await Promise.all(
        recommendations.map(async (rec) => {
          const [vendor, service] = await Promise.all([
            Vendor.first({ id: rec.vendorId }),
            rec.serviceId != null
              ? Service.first({ id: rec.serviceId })
              : Promise.resolve(null),
          ]);

          return {
            ...rec,
            vendor,
            service,
          };
        }),
      );

      return {
        ...conversation,
        messages,
        recommendations: enrichedRecommendations,
      };
    }),
  );
}

export async function createAIMessage(
  conversationId: number,
  role: "USER" | "ASSISTANT" | "SYSTEM",
  content: string,
) {
  return AIMessage.create({
    conversationId,
    role,
    content,
  });
}

export async function replaceConversationRecommendations(
  conversationId: number,
  items: CreateAIRecommendationInput[],
) {
  await AIRecommendation.where({
    conversationId,
  }).delete();

  if (items.length === 0) {
    return [];
  }

  const created = [];

  for (const item of items) {
    const record = await AIRecommendation.create({
      conversationId: item.conversationId,
      vendorId: item.vendorId,
      serviceId: item.serviceId ?? null,
      score:
        item.score != null ? item.score.toString() : null,
      reason: item.reason ?? null,
    });

    const [vendor, service] = await Promise.all([
      Vendor.first({ id: record.vendorId }),
      record.serviceId != null
        ? Service.first({ id: record.serviceId })
        : Promise.resolve(null),
    ]);

    created.push({
      ...record,
      vendor,
      service,
    });
  }

  return created;
}

async function getVendorContext(vendorId: number) {
  const [vendor, vendorLocations, reviews] =
    await Promise.all([
      Vendor.first({ id: vendorId }),
      VendorLocation.where({ vendorId }).all(),
      Review.where({
        vendorId,
        status: "PUBLISHED",
      }).all(),
    ]);

  if (!vendor || vendor.status !== "ACTIVE") {
    return null;
  }

  const locations = (
    await Promise.all(
      vendorLocations.map((vl) =>
        Location.first({ id: vl.locationId }),
      ),
    )
  ).filter((loc): loc is NonNullable<typeof loc> => loc !== null);

  const reviewCount = reviews.length;
  const averageRating =
    reviewCount > 0
      ? Number(
          (
            reviews.reduce((sum, r) => sum + r.rating, 0) /
            reviewCount
          ).toFixed(1),
        )
      : null;

  return {
    vendor,
    locations,
    reviewCount,
    averageRating,
  };
}

export async function queryServicesCatalog(params: {
  city?: string;
  district?: string;
  categoryName?: string;
  maxPrice?: number;
}) {
  const [allServices, allCategories] = await Promise.all([
    Service.where({ isActive: true }).all(),
    ServiceCategory.where({ isActive: true }).all(),
  ]);

  const categoryMap = new Map(
    allCategories.map((cat) => [cat.id, cat.name]),
  );

  const results = [];

  for (const service of allServices) {
    if (
      params.maxPrice != null &&
      Number(service.basePrice) > params.maxPrice
    ) {
      continue;
    }

    const categoryName =
      categoryMap.get(service.categoryId) ?? "General";

    if (params.categoryName) {
      const needle = params.categoryName.toLowerCase();
      const catMatch = categoryName
        .toLowerCase()
        .includes(needle);
      const nameMatch = service.name
        .toLowerCase()
        .includes(needle);

      if (!catMatch && !nameMatch) {
        continue;
      }
    }

    const vendorContext = await getVendorContext(
      service.vendorId,
    );

    if (!vendorContext) {
      continue;
    }

    if (params.city || params.district) {
      const cityNeedle = params.city?.toLowerCase();
      const districtNeedle =
        params.district?.toLowerCase();

      const hasLocation = vendorContext.locations.some(
        (loc) => {
          const locCity = loc.city?.toLowerCase() ?? "";
          const locDistrict = loc.district.toLowerCase();

          const cityOk = cityNeedle
            ? locCity.includes(cityNeedle) ||
              locDistrict.includes(cityNeedle)
            : true;

          const districtOk = districtNeedle
            ? locDistrict.includes(districtNeedle)
            : true;

          return cityOk && districtOk;
        },
      );

      if (!hasLocation) {
        continue;
      }
    }

    results.push({
      serviceId: service.id,
      serviceName: service.name,
      description: service.description,
      basePrice: Number(service.basePrice),
      durationMinutes: service.durationMinutes,
      category: categoryName,
      vendorId: vendorContext.vendor.id,
      vendorName: vendorContext.vendor.businessName,
      isVerified: vendorContext.vendor.isVerified,
      averageRating: vendorContext.averageRating,
      reviewCount: vendorContext.reviewCount,
      locations: vendorContext.locations.map((loc) => ({
        city: loc.city,
        district: loc.district,
        area: loc.area,
      })),
    });

    if (results.length >= 15) {
      break;
    }
  }

  return results;
}

export async function queryPackagesCatalog(params: {
  city?: string;
  district?: string;
  maxPrice?: number;
}) {
  const allPackages = await Package.where({
    isActive: true,
  }).all();

  const results = [];

  for (const pkg of allPackages) {
    if (
      params.maxPrice != null &&
      Number(pkg.price) > params.maxPrice
    ) {
      continue;
    }

    const vendorContext = await getVendorContext(
      pkg.vendorId,
    );

    if (!vendorContext) {
      continue;
    }

    if (params.city || params.district) {
      const cityNeedle = params.city?.toLowerCase();
      const districtNeedle =
        params.district?.toLowerCase();

      const hasLocation = vendorContext.locations.some(
        (loc) => {
          const locCity = loc.city?.toLowerCase() ?? "";
          const locDistrict = loc.district.toLowerCase();

          const cityOk = cityNeedle
            ? locCity.includes(cityNeedle) ||
              locDistrict.includes(cityNeedle)
            : true;

          const districtOk = districtNeedle
            ? locDistrict.includes(districtNeedle)
            : true;

          return cityOk && districtOk;
        },
      );

      if (!hasLocation) {
        continue;
      }
    }

    const pkgServices = await PackageService.where({
      packageId: pkg.id,
    }).all();

    const includedServices = (
      await Promise.all(
        pkgServices.map(async (ps) => {
          const svc = await Service.first({
            id: ps.serviceId,
          });

          if (!svc) {
            return null;
          }

          return {
            serviceId: ps.serviceId,
            serviceName: svc.name,
            quantity: ps.quantity,
          };
        }),
      )
    ).filter((item): item is NonNullable<typeof item> => item !== null);

    results.push({
      packageId: pkg.id,
      packageName: pkg.name,
      description: pkg.description,
      price: Number(pkg.price),
      vendorId: vendorContext.vendor.id,
      vendorName: vendorContext.vendor.businessName,
      isVerified: vendorContext.vendor.isVerified,
      averageRating: vendorContext.averageRating,
      reviewCount: vendorContext.reviewCount,
      includedServices,
      locations: vendorContext.locations.map((loc) => ({
        city: loc.city,
        district: loc.district,
        area: loc.area,
      })),
    });

    if (results.length >= 12) {
      break;
    }
  }

  return results;
}