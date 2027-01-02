import { withPayload } from "@payloadcms/next/withPayload"
import type { NextConfig } from "next"
import path from "path"
import { fileURLToPath } from "url"

import { bucketOf } from "./src/lib/photographs/bucket"

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

// Next.js has read .env by now. Settings that could be the live store's stop it here, before a page opens (CAT-37).
bucketOf(process.env)

const nextConfig: NextConfig = {
  // Next.js's own way to keep a drawn page, but for one that a save overtook (docs/adr/0012).
  cacheHandler: path.resolve(dirname, "./src/lib/kept-pages.ts"),
  // Dependabot proposes the updates (DEV-6 and DEV-17), so Next.js writes no reminders of them into AGENTS.md.
  experimental: { agentUpgrade: false },
  images: {
    // The resizer fetches this store's own photographs and nothing else (CAT-57). Next.js would follow three redirects
    // by itself, and looks at none of the addresses that they lead to.
    maximumRedirects: 0,
    localPatterns: [
      {
        pathname: "/api/media/file/**",
      },
    ],
  },
  reactStrictMode: true,
  turbopack: {
    root: path.resolve(dirname),
  },
}

const { headers: headersOfPanel, ...withPanel } = withPayload(nextConfig)
if (!headersOfPanel) throw new Error("Payload gives its panel no headers any more")

export default {
  ...withPanel,
  // Until ticket #18 builds the home, the logo and every other way home lead to About. That ticket takes this away:
  // Next.js looks here first, so the home would never open.
  redirects: () => Promise.resolve([{ source: "/", destination: "/about", permanent: false }]),
  // Payload asks each page's browser for its colour scheme, with a header that makes a new browser ask
  // for its first page again. The admin panel alone draws itself by it.
  headers: async () => [
    ...(await headersOfPanel()).map((rule) =>
      rule.headers.some(({ key }) => key === "Critical-CH")
        ? { ...rule, source: "/admin/:path*" }
        : rule
    ),
    // Who is signed in. At Back a browser takes what it kept, and would name a shopper who has signed out since.
    { source: "/api/users/me", headers: [{ key: "Cache-Control", value: "no-store" }] },
  ],
} satisfies NextConfig
