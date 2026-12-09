// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { RegisterClient } from "./RegisterClient";

const dict = {
  title: "Ideon",
  auth: {
    email: "Email",
    username: "Username",
    password: "Password",
    confirmPassword: "Confirm password",
    emailPlaceholder: "email",
    usernamePlaceholder: "username",
    confirmPasswordPlaceholder: "password",
    completeRegistrationTitle: "Complete registration",
    completeRegistrationSubtitle: "Subtitle",
    register: "Register",
  },
  account: {
    displayName: "Display name",
    displayNamePlaceholder: "name",
  },
  common: { error: "Error" },
};

vi.mock("@providers/I18nProvider", () => ({
  useI18n: () => ({ dict }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@setup/components/LanguageSelect", () => ({
  LanguageSelect: () => null,
}));
vi.mock("@components/ThemeSwitch", () => ({ ThemeSwitch: () => null }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("RegisterClient labels", () => {
  it("associates every visible label with its input", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ publicRegistrationEnabled: true }),
      })),
    );

    render(<RegisterClient />);
    await waitFor(() => expect(screen.getByText("Register")).toBeTruthy());

    for (const label of [
      "Email",
      "Username",
      "Display name",
      "Password",
      "Confirm password",
    ]) {
      const input = screen.getByLabelText(label, { selector: "input" });
      expect(input).toBeTruthy();
    }
  });
});
