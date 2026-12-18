import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "../prisma/db.js";

const User = db.orm.public.User;

async function main() {
  const email = "admin@eventrawb.com";
  const passwordHash = await bcrypt.hash("Admin@1234", 10);

  const existing = await User.first({ email });

  if (existing) {
    await User.where({ id: existing.id }).update({
      passwordHash,
      role: "ADMIN",
      isActive: true,
    });
    console.log(`Updated ADMIN user and reset password for ${email}`);
  } else {
    await User.create({
      email,
      username: "eventra_admin",
      name: "Eventra WB Admin",
      passwordHash,
      role: "ADMIN",
      isActive: true,
    });
    console.log(`Created ADMIN user ${email}`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => {
    process.exit(0);
  });
