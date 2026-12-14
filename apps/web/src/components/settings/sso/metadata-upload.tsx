"use client";

import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";

export interface ParsedMetadata {
  entityId: string | null;
  ssoUrl: string | null;
  certificate: string | null;
}

interface MetadataUploadProps {
  onParsed: (metadata: ParsedMetadata) => void;
  disabled?: boolean;
}

function firstText(document: Document, localName: string): string | null {
  const nodes = document.getElementsByTagNameNS("*", localName);
  const value = nodes.item(0)?.textContent?.trim() ?? "";

  return value.length > 0 ? value : null;
}

function firstAttribute(document: Document, localName: string, attribute: string): string | null {
  const node = document.getElementsByTagNameNS("*", localName).item(0);
  const value = node?.getAttribute(attribute)?.trim() ?? "";

  return value.length > 0 ? value : null;
}

function toPem(certificate: string): string {
  if (certificate.includes("BEGIN CERTIFICATE")) {
    return certificate.trim();
  }

  const lines = certificate.replace(/\s+/g, "").match(/.{1,64}/g) ?? [];

  return `-----BEGIN CERTIFICATE-----\n${lines.join("\n")}\n-----END CERTIFICATE-----`;
}

function MetadataUpload({ onParsed, disabled = false }: MetadataUploadProps) {
  const t = useTranslations("Settings.sso");
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  async function handleFile(file: File | undefined): Promise<void> {
    setError(null);
    setStatus("");

    if (!file) {
      return;
    }

    try {
      const xml = await file.text();
      const document = new DOMParser().parseFromString(xml, "application/xml");

      if (document.getElementsByTagName("parsererror").length > 0) {
        throw new Error("invalid");
      }

      const descriptor = document.getElementsByTagNameNS("*", "EntityDescriptor").item(0);
      const ssoUrl = firstAttribute(document, "SingleSignOnService", "Location");
      const certificate = firstText(document, "X509Certificate");

      if (!ssoUrl && !certificate) {
        throw new Error("invalid");
      }

      onParsed({
        entityId: descriptor?.getAttribute("entityID") ?? null,
        ssoUrl,
        certificate: certificate ? toPem(certificate) : null,
      });
      setStatus(t("uploadSuccess"));
    } catch {
      setError(t("uploadFailed"));
    } finally {
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  return (
    <div className="space-y-2">
      <label htmlFor="sso-metadata-file" className="text-sm font-medium">
        {t("uploadMetadata")}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          id="sso-metadata-file"
          type="file"
          accept=".xml,application/xml,text/xml"
          disabled={disabled}
          className="sr-only"
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          <Upload aria-hidden="true" />
          {t("uploadMetadataAction")}
        </Button>
        <span className="text-xs text-muted-foreground">{t("uploadMetadataHint")}</span>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <p role="status" aria-live="polite" className="text-sm text-success">
        {status}
      </p>
    </div>
  );
}

export { MetadataUpload };
