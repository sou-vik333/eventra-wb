import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "../prisma/db.js";

const User = db.orm.public.User;
const Vendor = db.orm.public.Vendor;
const ServiceCategory = db.orm.public.ServiceCategory;
const Service = db.orm.public.Service;
const Location = db.orm.public.Location;
const VendorLocation = db.orm.public.VendorLocation;
const Package = db.orm.public.Package;
const PackageService = db.orm.public.PackageService;
const Event = db.orm.public.Event;
const Booking = db.orm.public.Booking;
const Review = db.orm.public.Review;
const AuditLog = db.orm.public.AuditLog;

async function main() {
  // 1. Service Categories
  let photoCat = await ServiceCategory.first({ name: "Photography" });
  if (!photoCat) {
    photoCat = await ServiceCategory.create({
      name: "Photography",
      description: "Wedding, event, and candid photography services",
      isActive: true,
    });
  }

  let cateringCat = await ServiceCategory.first({ name: "Catering" });
  if (!cateringCat) {
    cateringCat = await ServiceCategory.create({
      name: "Catering",
      description: "Traditional Bengali and multi-cuisine catering",
      isActive: true,
    });
  }

  // 2. Locations (West Bengal)
  let kolkata = await Location.first({ district: "Kolkata", city: "Kolkata" });
  if (!kolkata) {
    kolkata = await Location.create({
      district: "Kolkata",
      city: "Kolkata",
      area: "Salt Lake",
      pincode: "700091",
      state: "West Bengal",
    });
  }

  let howrah = await Location.first({ district: "Howrah", city: "Howrah" });
  if (!howrah) {
    howrah = await Location.create({
      district: "Howrah",
      city: "Howrah",
      area: "Shibpur",
      pincode: "711102",
      state: "West Bengal",
    });
  }

  // 3. Sample Customer
  const customerEmail = "customer@eventrawb.com";
  let customer = await User.first({ email: customerEmail });
  if (!customer) {
    customer = await User.create({
      email: customerEmail,
      username: "souvik_customer",
      name: "Ananya Chatterjee",
      phone: "9830011223",
      passwordHash: await bcrypt.hash("Customer@1234", 10),
      role: "CUSTOMER",
      isActive: true,
    });
  }

  // 4. Vendor 1 (ACTIVE & Verified)
  const v1Email = "lens@eventrawb.com";
  let v1User = await User.first({ email: v1Email });
  if (!v1User) {
    v1User = await User.create({
      email: v1Email,
      username: "bengal_lens",
      name: "Arjun Sengupta",
      phone: "9831122334",
      passwordHash: await bcrypt.hash("Vendor@1234", 10),
      role: "VENDOR",
      isActive: true,
    });
  }

  let vendor1 = await Vendor.first({ userId: v1User.id });
  if (!vendor1) {
    vendor1 = await Vendor.create({
      userId: v1User.id,
      businessName: "Bengal Lens Studio",
      description: "Candid wedding & reception photography across Kolkata.",
      phone: "9831122334",
      email: v1Email,
      status: "ACTIVE",
      isVerified: true,
    });
  }

  const v1Loc = await VendorLocation.first({
    vendorId: vendor1.id,
    locationId: kolkata.id,
  });
  if (!v1Loc) {
    await VendorLocation.create({
      vendorId: vendor1.id,
      locationId: kolkata.id,
    });
  }

  let v1Service = await Service.first({
    vendorId: vendor1.id,
    name: "Full Wedding Photography",
  });
  if (!v1Service) {
    v1Service = await Service.create({
      vendorId: vendor1.id,
      categoryId: photoCat.id,
      name: "Full Wedding Photography",
      description: "Pre-wedding, wedding day, and reception coverage.",
      basePrice: "45000",
      durationMinutes: 480,
      isActive: true,
    });
  }

  let v1Package = await Package.first({
    vendorId: vendor1.id,
    name: "Kolkata Royal Wedding Combo",
  });
  if (!v1Package) {
    v1Package = await Package.create({
      vendorId: vendor1.id,
      name: "Kolkata Royal Wedding Combo",
      description: "Complete photography + candid album package.",
      price: "55000",
      isActive: true,
    });
  }

  const pkgSvc = await PackageService.first({
    packageId: v1Package.id,
    serviceId: v1Service.id,
  });
  if (!pkgSvc) {
    await PackageService.create({
      packageId: v1Package.id,
      serviceId: v1Service.id,
      quantity: 1,
    });
  }

  // 5. Vendor 2 (PENDING & Unverified - for Admin Approval testing)
  const v2Email = "catering@eventrawb.com";
  let v2User = await User.first({ email: v2Email });
  if (!v2User) {
    v2User = await User.create({
      email: v2Email,
      username: "royal_bangla_catering",
      name: "Subhajit Banerjee",
      phone: "9832233445",
      passwordHash: await bcrypt.hash("Vendor@1234", 10),
      role: "VENDOR",
      isActive: true,
    });
  }

  let vendor2 = await Vendor.first({ userId: v2User.id });
  if (!vendor2) {
    vendor2 = await Vendor.create({
      userId: v2User.id,
      businessName: "Royal Bangla Catering",
      description: "Authentic Bengali feast catering for weddings & Annaprashan.",
      phone: "9832233445",
      email: v2Email,
      status: "PENDING",
      isVerified: false,
    });
  }

  const v2Loc = await VendorLocation.first({
    vendorId: vendor2.id,
    locationId: howrah.id,
  });
  if (!v2Loc) {
    await VendorLocation.create({
      vendorId: vendor2.id,
      locationId: howrah.id,
    });
  }

  const v2Service = await Service.first({
    vendorId: vendor2.id,
    name: "Traditional Bengali Wedding Menu",
  });
  if (!v2Service) {
    await Service.create({
      vendorId: vendor2.id,
      categoryId: cateringCat.id,
      name: "Traditional Bengali Wedding Menu",
      description: "Multi-course catering per plate (min 150 guests).",
      basePrice: "850",
      isActive: true,
    });
  }

  // 6. Sample Event, Booking & PENDING Review
  let event = await Event.first({
    userId: customer.id,
    name: "Chatterjee Family Wedding",
  });
  if (!event) {
    event = await Event.create({
      userId: customer.id,
      name: "Chatterjee Family Wedding",
      type: "WEDDING",
      description: "Winter wedding celebration in Salt Lake.",
      guestCount: 250,
      budget: "350000",
      locationId: kolkata.id,
      status: "ACTIVE",
    });
  }

  let booking = await Booking.first({
    eventId: event.id,
    vendorId: vendor1.id,
  });
  if (!booking) {
    booking = await Booking.create({
      eventId: event.id,
      vendorId: vendor1.id,
      serviceId: v1Service.id,
      packageId: v1Package.id,
      packageNameSnapshot: v1Package.name,
      status: "COMPLETED",
      quantity: 1,
      totalAmount: "55000",
      notes: "Includes drone shots at the venue.",
    });
  }

  const existingReview = await Review.first({ bookingId: booking.id });
  if (!existingReview) {
    await Review.create({
      userId: customer.id,
      vendorId: vendor1.id,
      bookingId: booking.id,
      rating: 5,
      comment: "Amazing photography team! Every ritual was captured beautifully.",
      status: "PENDING",
    });
  }

  // 7. Sample Audit Log
  const existingLog = await AuditLog.first({
    action: "SEED_INITIALIZED",
    entity: "System",
  });
  if (!existingLog) {
    const admin = await User.first({ email: "admin@eventrawb.com" });
    await AuditLog.create({
      userId: admin?.id ?? null,
      action: "SEED_INITIALIZED",
      entity: "System",
      description: "Seeded sample West Bengal vendors, packages, booking, and pending review.",
    });
  }

  console.log("Seed complete!");
  console.log("Customer login: customer@eventrawb.com / Customer@1234");
  console.log("Vendor 1 (ACTIVE): lens@eventrawb.com / Vendor@1234");
  console.log("Vendor 2 (PENDING): catering@eventrawb.com / Vendor@1234");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(() => {
    process.exit(0);
  });
