import { FunctionDeclaration, Type } from "@google/genai";
import {
  queryPackagesCatalog,
  queryServicesCatalog,
} from "../repositories/ai.repository.js";

export const aiDatabaseToolDeclarations: FunctionDeclaration[] = [
  {
    name: "search_services_catalog",
    description:
      "Search active vendor services in West Bengal by city, district, service category, or maximum price in INR.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        city: {
          type: Type.STRING,
          description:
            "City in West Bengal such as Kolkata, Howrah, Siliguri, Durgapur, Asansol.",
        },
        district: {
          type: Type.STRING,
          description:
            "District in West Bengal such as Kolkata, Howrah, North 24 Parganas, South 24 Parganas, Darjeeling, Paschim Bardhaman.",
        },
        categoryName: {
          type: Type.STRING,
          description:
            "Service category or keyword such as Catering, Photography, Decoration, Venue, Makeup, Sound.",
        },
        maxPrice: {
          type: Type.NUMBER,
          description:
            "Maximum base price in INR.",
        },
      },
    },
  },
  {
    name: "search_packages_catalog",
    description:
      "Search bundled vendor event packages in West Bengal by city, district, or maximum package price in INR.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        city: {
          type: Type.STRING,
          description:
            "City in West Bengal such as Kolkata, Howrah, Siliguri, Durgapur.",
        },
        district: {
          type: Type.STRING,
          description:
            "District in West Bengal.",
        },
        maxPrice: {
          type: Type.NUMBER,
          description:
            "Maximum package price in INR.",
        },
      },
    },
  },
];

export async function executeAIDatabaseTool(
  name: string,
  args: Record<string, unknown>,
) {
  if (name === "search_services_catalog") {
    return queryServicesCatalog({
      city:
        typeof args.city === "string"
          ? args.city
          : undefined,
      district:
        typeof args.district === "string"
          ? args.district
          : undefined,
      categoryName:
        typeof args.categoryName === "string"
          ? args.categoryName
          : undefined,
      maxPrice:
        typeof args.maxPrice === "number"
          ? args.maxPrice
          : undefined,
    });
  }

  if (name === "search_packages_catalog") {
    return queryPackagesCatalog({
      city:
        typeof args.city === "string"
          ? args.city
          : undefined,
      district:
        typeof args.district === "string"
          ? args.district
          : undefined,
      maxPrice:
        typeof args.maxPrice === "number"
          ? args.maxPrice
          : undefined,
    });
  }

  return {
    error: `Unknown tool: ${name}`,
  };
}