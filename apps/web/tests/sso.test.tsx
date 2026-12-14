import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SsoLoginButton } from "@/components/auth/sso-login-button";
import { SsoSettingsForm } from "@/components/settings/sso-settings-form";
import { MetadataUpload } from "@/components/settings/sso/metadata-upload";
import { ApiError } from "@/lib/api/client";
import { fetchSsoStatus } from "@/lib/api/sso";

import { renderWithIntl } from "./test-utils";

import type { SsoConfig } from "@/lib/api/sso";

const settingsState = vi.hoisted(() => ({
  role: "owner" as "owner" | "member",
  config: undefined as SsoConfig | undefined,
  isLoading: false,
  isError: false,
  error: null as unknown,
  refetch: vi.fn(async () => undefined),
  updateMutate: vi.fn(async () => undefined),
  updatePending: false,
  testMutate: vi.fn(async () => ({
    status: "success" as const,
    message: "ok",
    checks: [{ name: "discovery", ok: true }],
    testedAt: new Date("2026-12-14T10:00:00.000Z").toISOString(),
  })),
  testPending: false,
  testData: undefined as unknown,
}));

vi.mock("@/lib/settings/use-sso-settings", () => ({
  useSsoSettings: () => ({
    role: settingsState.role,
    config: settingsState.config,
    isLoading: settingsState.isLoading,
    isError: settingsState.isError,
    error: settingsState.error,
    refetch: settingsState.refetch,
  }),
  useSsoSettingsMutations: () => ({
    update: {
      mutateAsync: settingsState.updateMutate,
      isPending: settingsState.updatePending,
    },
    test: {
      mutateAsync: settingsState.testMutate,
      isPending: settingsState.testPending,
      data: settingsState.testData,
    },
  }),
}));

vi.mock("@/lib/api/sso", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/sso")>();

  return {
    ...actual,
    fetchSsoStatus: vi.fn(),
  };
});

function config(overrides: Partial<SsoConfig> = {}): SsoConfig {
  return {
    provider: "oidc",
    enabled: true,
    enforced: false,
    issuer: "https://idp.example.com",
    clientId: "client-id",
    hasClientSecret: true,
    metadataUrl: null,
    ssoUrl: null,
    certificate: null,
    attributeMapping: { email: "email", name: "name" },
    roleMapping: { claim: "groups", rules: [{ value: "admins", role: "admin" }] },
    testedAt: "2026-12-14T10:00:00.000Z",
    testStatus: "success",
    createdAt: "2026-12-14T09:00:00.000Z",
    updatedAt: "2026-12-14T10:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  settingsState.role = "owner";
  settingsState.config = undefined;
  settingsState.isLoading = false;
  settingsState.isError = false;
  settingsState.error = null;
  settingsState.updateMutate.mockClear();
  settingsState.testMutate.mockClear();
  settingsState.testData = undefined;
  settingsState.updatePending = false;
  settingsState.testPending = false;
  vi.mocked(fetchSsoStatus).mockReset();
});

describe("SSO settings", () => {
  it("shows the empty state and saves OIDC configuration", async () => {
    const user = userEvent.setup();

    renderWithIntl(<SsoSettingsForm />);

    expect(screen.getByText("SSO belum dikonfigurasi")).toBeInTheDocument();

    await user.type(screen.getByLabelText("URL issuer"), "https://idp.example.com");
    await user.type(screen.getByLabelText("Client ID"), "client-id");
    await user.type(screen.getByLabelText("Client secret"), "super-secret");
    await user.click(screen.getByRole("button", { name: "Simpan pengaturan SSO" }));

    await waitFor(() => expect(settingsState.updateMutate).toHaveBeenCalledTimes(1));
    expect(settingsState.updateMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "oidc",
        issuer: "https://idp.example.com",
        clientId: "client-id",
        clientSecret: "super-secret",
        enabled: false,
      }),
    );
    expect(await screen.findByText("Pengaturan SSO tersimpan.")).toBeInTheDocument();
  });

  it("requires a client secret when none is stored", async () => {
    const user = userEvent.setup();

    renderWithIntl(<SsoSettingsForm />);

    await user.type(screen.getByLabelText("URL issuer"), "https://idp.example.com");
    await user.type(screen.getByLabelText("Client ID"), "client-id");
    await user.click(screen.getByRole("button", { name: "Simpan pengaturan SSO" }));

    expect(await screen.findByText("Masukkan client secret.")).toBeInTheDocument();
    expect(settingsState.updateMutate).not.toHaveBeenCalled();
  });

  it("tests the connection and renders the checks", async () => {
    const user = userEvent.setup();

    settingsState.config = config();
    settingsState.testData = {
      status: "success",
      message: "ok",
      checks: [
        { name: "discovery", ok: true },
        { name: "jwks", ok: true },
      ],
      testedAt: "2026-12-14T10:00:00.000Z",
    };

    renderWithIntl(<SsoSettingsForm />);
    await user.click(screen.getByRole("button", { name: "Uji koneksi" }));

    await waitFor(() => expect(settingsState.testMutate).toHaveBeenCalledTimes(1));
    expect((await screen.findAllByText("Koneksi SSO berfungsi.")).length).toBeGreaterThan(0);
    expect(screen.getByText("✓ discovery")).toBeInTheDocument();
    expect(screen.getByText("✓ jwks")).toBeInTheDocument();
  });

  it("confirms before enforcing SSO and sends the confirmation flag", async () => {
    const user = userEvent.setup();

    settingsState.config = config();
    renderWithIntl(<SsoSettingsForm />);

    await user.click(screen.getByRole("checkbox", { name: /Wajibkan SSO/ }));
    expect(await screen.findByText("Wajibkan single sign-on?")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Wajibkan SSO" }));

    await waitFor(() => expect(settingsState.updateMutate).toHaveBeenCalledTimes(1));
    expect(settingsState.updateMutate).toHaveBeenCalledWith(
      expect.objectContaining({ enforced: true, confirmEnforcement: true }),
    );
  });

  it("locks configuration fields while enforcement is active", () => {
    settingsState.config = config({ enforced: true });

    renderWithIntl(<SsoSettingsForm />);

    expect(screen.getByLabelText("Client ID")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Uji koneksi" })).toBeDisabled();
    expect(screen.getByText(/Enforcement SSO aktif/)).toBeInTheDocument();
  });

  it("shows an owner-only state for non-owners", () => {
    settingsState.role = "member";

    renderWithIntl(<SsoSettingsForm />);

    expect(screen.getByText("Hanya owner")).toBeInTheDocument();
  });

  it("shows a retryable error state", async () => {
    const user = userEvent.setup();

    settingsState.isError = true;
    settingsState.error = new ApiError({
      type: "about:blank",
      title: "Internal Server Error",
      status: 500,
      detail: "The request failed.",
      instance: "/api/v1/organizations/current/sso",
      requestId: "req-1",
    });

    renderWithIntl(<SsoSettingsForm />);

    expect(screen.getByText("Gagal memuat pengaturan SSO")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(settingsState.refetch).toHaveBeenCalledTimes(1);
  });
});

describe("SsoLoginButton", () => {
  it("requires a workspace slug", async () => {
    const user = userEvent.setup();

    renderWithIntl(<SsoLoginButton />);
    await user.click(screen.getByRole("button", { name: "Lanjut dengan SSO" }));

    expect(
      await screen.findByText("Masukkan slug workspace untuk melanjutkan dengan SSO."),
    ).toBeInTheDocument();
    expect(fetchSsoStatus).not.toHaveBeenCalled();
  });

  it("redirects to the provider start endpoint", async () => {
    const user = userEvent.setup();
    const assign = vi.fn();

    Object.defineProperty(window, "location", {
      configurable: true,
      value: { assign, href: "http://localhost/" },
    });
    vi.mocked(fetchSsoStatus).mockResolvedValue({
      organizationName: "Acme",
      provider: "oidc",
      enforced: true,
    });

    renderWithIntl(<SsoLoginButton />);
    await user.type(screen.getByLabelText("Slug workspace"), "acme");
    await user.click(screen.getByRole("button", { name: "Lanjut dengan SSO" }));

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(assign).toHaveBeenCalledWith("http://localhost:4000/api/v1/auth/sso/oidc/acme/start");
  });

  it("reports a workspace without SSO", async () => {
    const user = userEvent.setup();

    vi.mocked(fetchSsoStatus).mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "Not Found",
        status: 404,
        detail: "SSO is not enabled.",
        instance: "/api/v1/auth/sso/acme",
        requestId: "req-1",
        code: "SSO_NOT_CONFIGURED",
      }),
    );

    renderWithIntl(<SsoLoginButton />);
    await user.type(screen.getByLabelText("Slug workspace"), "acme");
    await user.click(screen.getByRole("button", { name: "Lanjut dengan SSO" }));

    expect(await screen.findByText("Workspace ini tidak mengaktifkan SSO.")).toBeInTheDocument();
  });
});

describe("MetadataUpload", () => {
  it("parses the SSO URL and certificate from metadata XML", async () => {
    const user = userEvent.setup();
    const onParsed = vi.fn();
    const certificate = "MIIC8DCCAdigAwIBAgIUbqy+oZuu1L4s4+9exv6Ri+Wz5WUwDQYJKoZIhvcNAQEL";
    const xml = `<?xml version="1.0"?>
      <md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="https://idp.example.com/metadata">
        <md:IDPSSODescriptor>
          <md:KeyDescriptor use="signing">
            <ds:KeyInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#">
              <ds:X509Data><ds:X509Certificate>${certificate}</ds:X509Certificate></ds:X509Data>
            </ds:KeyInfo>
          </md:KeyDescriptor>
          <md:SingleSignOnService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="https://idp.example.com/sso"/>
        </md:IDPSSODescriptor>
      </md:EntityDescriptor>`;

    renderWithIntl(<MetadataUpload onParsed={onParsed} />);

    await user.upload(
      screen.getByLabelText("Unggah metadata XML"),
      new File([xml], "metadata.xml", { type: "application/xml" }),
    );

    await waitFor(() => expect(onParsed).toHaveBeenCalledTimes(1));
    expect(onParsed).toHaveBeenCalledWith({
      entityId: "https://idp.example.com/metadata",
      ssoUrl: "https://idp.example.com/sso",
      certificate: expect.stringContaining("-----BEGIN CERTIFICATE-----"),
    });
    expect(await screen.findByText("Metadata dimuat ke formulir.")).toBeInTheDocument();
  });

  it("rejects a file that is not SAML metadata", async () => {
    const user = userEvent.setup();
    const onParsed = vi.fn();

    renderWithIntl(<MetadataUpload onParsed={onParsed} />);
    await user.upload(
      screen.getByLabelText("Unggah metadata XML"),
      new File(["<broken"], "broken.xml", { type: "application/xml" }),
    );

    expect(await screen.findByText("File ini bukan metadata SAML yang valid.")).toBeInTheDocument();
    expect(onParsed).not.toHaveBeenCalled();
  });
});
