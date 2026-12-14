# SAML test fixtures

`idp-key.pem` and `idp-cert.pem` are a throwaway RSA key pair generated only for
the SSO unit and integration tests. They are not used by the application, are
never loaded in production, and must not be reused for any real identity
provider.

The integration test signs SAML assertions with this key and configures the
matching certificate as the IdP signing certificate. Replace the fixtures only
if you also update `apps/api/tests/sso.integration.test.ts`.
