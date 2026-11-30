import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";

// The GET and invalid POST paths must never query a database.
process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:1/unused";
const { default: contactHandler } = await import("../api/contact");
const { registerRoutes } = await import("./routes");

test("Vercel contact API refuses anonymous record reads", async () => {
  const response = {
    code: 0,
    headers: {} as Record<string, string>,
    payload: null as unknown,
    setHeader(name: string, value: string) {
      this.headers[name] = value;
      return this;
    },
    status(code: number) {
      this.code = code;
      return this;
    },
    json(payload: unknown) {
      this.payload = payload;
      return this;
    },
  };

  await contactHandler({ method: "GET" }, response);
  assert.equal(response.code, 405);
  assert.equal(response.headers.Allow, "POST");
  assert.deepEqual(response.payload, { success: false, message: "Method not allowed" });
});

test("Express contact API refuses record reads and keeps form validation", async () => {
  const app = express();
  app.use(express.json());
  const server = await registerRoutes(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  try {
    const port = (server.address() as AddressInfo).port;
    const base = "http://127.0.0.1:" + port + "/api/contact";
    const read = await fetch(base);
    assert.equal(read.status, 405);
    assert.equal(read.headers.get("allow"), "POST");
    assert.deepEqual(await read.json(), { success: false, message: "Method not allowed" });

    const invalidWrite = await fetch(base, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    assert.equal(invalidWrite.status, 400);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve()),
    );
  }
});
