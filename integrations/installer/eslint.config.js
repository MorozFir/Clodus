// EN: ESLint flat config: typescript-eslint strict-type-checked, zero warnings (enforced by --max-warnings 0).
// RU: Плоская конфигурация ESLint: typescript-eslint strict-type-checked, ноль предупреждений (--max-warnings 0).
import eslint from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", "coverage/**", "testdata/**", "node_modules/**"] },
  eslint.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ["**/*.js"],
    extends: [tseslint.configs.disableTypeChecked],
  },
);
