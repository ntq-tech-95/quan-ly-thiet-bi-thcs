import os from "node:os";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const url = new URL(request.url);
  const port = url.port || "3000";

  const interfaces = os.networkInterfaces();
  const addresses: Array<{ name: string; ip: string; url: string }> = [];

  for (const [name, list] of Object.entries(interfaces)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family === "IPv4" && !info.internal) {
        addresses.push({
          name,
          ip: info.address,
          url: `http://${info.address}:${port}`,
        });
      }
    }
  }

  return NextResponse.json({
    port,
    hostname: os.hostname(),
    addresses,
    primaryUrl: addresses[0]?.url || `http://localhost:${port}`,
  });
}
