import bcrypt from "bcryptjs";

import {
  createUser,
  findUserByEmail,
} from "../repositories/user.repository.js";

import {
  generateToken,
  type JwtPayload,
} from "../utils/jwt.js";

import type {
  LoginInput,
  RegisterInput,
} from "../validators/auth.validator.js";

export async function registerUser(input: RegisterInput) {
  const existingUser = await findUserByEmail(input.email);

  if (existingUser) {
    throw new Error("Email is already registered");
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  const role = input.role === "VENDOR" ? "VENDOR" : "CUSTOMER";

  const user = await createUser({
    email: input.email,
    username: input.username ?? null,
    name: input.name ?? null,
    passwordHash,
    phone: input.phone ?? null,
    role,
    isActive: true,
  });

  const payload: JwtPayload = {
    userId: user.id,
    role: user.role,
  };

  const token = generateToken(payload);

  return {
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      name: user.name,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
    },
    token,
  };
}

export async function loginUser(input: LoginInput) {
  const user = await findUserByEmail(input.email);

  if (!user) {
    throw new Error("Invalid email or password");
  }

  if (!user.isActive) {
    throw new Error("Account is inactive");
  }

  const passwordMatches = await bcrypt.compare(
    input.password,
    user.passwordHash,
  );

  if (!passwordMatches) {
    throw new Error("Invalid email or password");
  }

  const payload: JwtPayload = {
    userId: user.id,
    role: user.role,
  };

  const token = generateToken(payload);

  return {
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      name: user.name,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
    },
    token,
  };
}
