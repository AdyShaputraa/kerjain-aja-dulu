-- CreateEnum
CREATE TYPE "SsoProvider" AS ENUM ('oidc', 'saml');

-- CreateEnum
CREATE TYPE "SsoTestStatus" AS ENUM ('success', 'failed');

-- CreateTable
CREATE TABLE "sso_configs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "provider" "SsoProvider" NOT NULL DEFAULT 'oidc',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "enforced" BOOLEAN NOT NULL DEFAULT false,
    "issuer" TEXT,
    "client_id" TEXT,
    "client_secret_encrypted" TEXT,
    "metadata_url" TEXT,
    "sso_url" TEXT,
    "certificate" TEXT,
    "attribute_mapping" JSONB NOT NULL DEFAULT '{}',
    "role_mapping" JSONB NOT NULL DEFAULT '{}',
    "tested_at" TIMESTAMP(3),
    "test_status" "SsoTestStatus",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sso_configs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sso_configs_organization_id_key" ON "sso_configs"("organization_id");

-- AddForeignKey
ALTER TABLE "sso_configs" ADD CONSTRAINT "sso_configs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
