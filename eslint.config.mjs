import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  { ignores: [".next/**", "node_modules/**", "site/**", "review/**", "drizzle/**", "app/_legacy-home/**", "next-env.d.ts", "test-results/**", "playwright-report/**"] },
  { rules: { "@next/next/no-html-link-for-pages": "off", "@next/next/no-img-element": "off" } },
];

export default config;
