import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// Lets a phone on the same Wi-Fi use the dev server (npm run dev:https) through this machine's
// own LAN addresses or its .local name. Only affects `next dev`.
const lanAddresses = Object.values(networkInterfaces())
  .flat()
  .filter((address) => address && address.family === "IPv4" && !address.internal)
  .map((address) => address!.address);

const nextConfig: NextConfig = {
  // Self-contained server in .next/standalone, used by the Docker image (see Dockerfile).
  output: "standalone",
  allowedDevOrigins: [...lanAddresses, "*.local"],
};

export default nextConfig;
