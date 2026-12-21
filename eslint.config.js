import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // Lint only our own code: tools may add hidden folders such as .github/.
  { ignores: ["**/dist/**", "**/node_modules/**", "apps/server/data/**", ".*/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // TypeScript already checks undefined names.
    rules: {
      "no-undef": "off",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    ...reactHooks.configs.flat.recommended,
  },
);
