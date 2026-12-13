import { getTranslations } from "next-intl/server";

import { ListView } from "@/components/workspace/views/list-view";
import { parseViewFilters, parseViewSort } from "@/lib/views/filters";

export async function generateMetadata() {
  const t = await getTranslations("Views");

  return {
    title: t("metaTitleList"),
  };
}

function toSearchParams(input: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(input)) {
    if (Array.isArray(value)) {
      for (const entry of value) {
        params.append(key, entry);
      }
    } else if (value !== undefined) {
      params.set(key, value);
    }
  }

  return params;
}

export default async function ProjectListViewPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { projectId } = await params;
  const search = toSearchParams(await searchParams);

  return (
    <ListView
      projectId={projectId}
      initialFilters={parseViewFilters(search)}
      initialSort={parseViewSort(search)}
    />
  );
}
