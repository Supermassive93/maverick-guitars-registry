import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  // House rule: photos are drawn only through TilePhoto / FullPhoto (src/components/Photo.tsx), so tiles always use
  // the reduced copy and full images load only when opened. Raw <img> is for non-photo graphics and needs a disable comment.
  {
    rules: {
      "no-restricted-syntax": ["error", {
        selector: "JSXOpeningElement[name.name='img']",
        message: "Use <TilePhoto> or <FullPhoto> from @/components/Photo (see src/lib/image-rules.ts).",
      }],
    },
  },
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
