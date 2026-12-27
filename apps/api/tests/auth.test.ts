import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const { mockQuery } = vi.hoisted(() => ({mockQuery: vi.fn(),}));
vi.mock("../src/config/database.js", () => ({pool: {query: mockQuery,},}));
import request from "supertest";import app from "../src/server.js";
beforeEach(() => {vi.clearAllMocks();
});
afterEach(() => {
    vi.unstubAllEnvs();
  });
describe("User Registration API", () => {
 it("should return 400 when registration details are invalid", 
    async () => {const response = await request(app).post("/api/auth/register").send({name: "A",email: "invalid-email",password: "123",});
    expect(response.status).toBe(400);
expect(response.body.message).toBe("Invalid registration details");
});
it("should return 409 when email is already registered", async () => {mockQuery.mockResolvedValueOnce({rows: [{ id: "existing-user" }],});
const response = await request(app)
  .post("/api/auth/register")
  .send({
    name: "Prashant",
    email: "test@example.com",
    password: "password123",
  });

expect(response.status).toBe(409);
expect(response.body.message).toBe("Email is already registered");
});
it("should register a new user successfully", async () => {mockQuery.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({rows: [{id: "new-user",name: "Prashant",email: "test@example.com",}],});
const response = await request(app)
  .post("/api/auth/register")
  .send({
    name: "Prashant",
    email: "test@example.com",
    password: "password123",
  });

expect(response.status).toBe(201);
expect(response.body.message).toBe("Registration successful");
expect(response.body.user.email).toBe("test@example.com");
expect(response.body.token).toBeDefined();
});
it("should return 400 when password exceeds 72 bytes", async () => {const response = await request(app).post("/api/auth/register").send({name: "Prashant",email: "test@example.com",password: "é".repeat(37),});
expect(response.status).toBe(400);
expect(response.body.message).toBe("Password must not exceed 72 bytes");
expect(mockQuery).not.toHaveBeenCalled();
});
it("should return 500 when registration database query fails", async () => {mockQuery.mockRejectedValueOnce(new Error("Database connection failed"));
    const response = await request(app)
  .post("/api/auth/register")
  .send({
    name: "Prashant",
    email: "test@example.com",
    password: "password123",
  });

expect(response.status).toBe(500);
expect(response.body.message).toBe("Unable to register user");
});
it("should return 409 when database reports duplicate email", async () => {mockQuery.mockRejectedValueOnce({code: "23505",});const response = await request(app)
  .post("/api/auth/register")
  .send({
    name: "Prashant",
    email: "test@example.com",
    password: "password123",
  });

expect(response.status).toBe(409);
expect(response.body.message).toBe("Email is already registered");});
it("should return 500 when JWT_SECRET is missing", async () => {
    vi.stubEnv("JWT_SECRET", "");
  
    mockQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{
          id: "new-user",
          name: "Prashant",
          email: "test@example.com",
        }],
      });
  
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Prashant",
        email: "test@example.com",
        password: "password123",
      });
  
    expect(response.status).toBe(500);
    expect(response.body.message).toBe("Unable to register user");
  });
});
describe("User Login API", () => {it("should return 400 when login details are invalid", async () => {const response = await request(app).post("/api/auth/login").send({email: "wrong-email",password: "",});
expect(response.status).toBe(400);
expect(response.body.message).toBe("Invalid login details");
});
it("should return 401 when user does not exist", async () => {mockQuery.mockResolvedValueOnce({ rows: [] });const response = await request(app)
  .post("/api/auth/login")
  .send({
    email: "unknown@example.com",
    password: "password123",
  });

expect(response.status).toBe(401);
expect(response.body.message).toBe("Invalid email or password");
});it("should return 401 when password is incorrect", async () => {mockQuery.mockResolvedValueOnce({rows: [{id: "user-1",name: "Prashant",email: "test@example.com",password_hash: "$2a$10$invalidhash",}],});
const response = await request(app)
  .post("/api/auth/login")
  .send({
    email: "test@example.com",
    password: "wrongpassword",
  });

expect(response.status).toBe(401);
expect(response.body.message).toBe("Invalid email or password");});it("should login a user successfully", async () => {const bcrypt = await import("bcryptjs");const passwordHash = await bcrypt.hash("password123", 10);mockQuery.mockResolvedValueOnce({
  rows: [{
    id: "user-1",
    name: "Prashant",
    email: "test@example.com",
    password_hash: passwordHash,
  }],
});

const response = await request(app)
  .post("/api/auth/login")
  .send({
    email: "test@example.com",
    password: "password123",
  });

expect(response.status).toBe(200);
expect(response.body.message).toBe("Login successful");
expect(response.body.user.email).toBe("test@example.com");
expect(response.body.token).toBeDefined();
  });
  it("should return 500 when login database query fails", async () => {
    mockQuery.mockRejectedValueOnce(
      new Error("Database connection failed")
    );
  
    const response = await request(app)
      .post("/api/auth/login")
      .send({
        email: "test@example.com",
        password: "password123",
      });
  
    expect(response.status).toBe(500);
    expect(response.body.message).toBe("Unable to login");
  });
});