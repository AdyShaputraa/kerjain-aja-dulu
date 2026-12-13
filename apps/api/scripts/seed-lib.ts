import { createHash } from "node:crypto";

import { rebalancedPosition } from "../src/lib/fractional-index.js";
import { prisma } from "../src/lib/prisma.js";
import { createUser, findUserByEmail } from "../src/modules/auth/auth.repository.js";
import { hashPassword } from "../src/modules/auth/password.service.js";
import { ensureMembership } from "../src/modules/memberships/membership.repository.js";
import {
  ensureOrganization,
  findOrganizationBySlug,
} from "../src/modules/organizations/organization.repository.js";
import { createTenantContext } from "../src/modules/tenancy/tenant-context.js";

import type { MembershipRole, Prisma } from "@prisma/client";

export interface SeedBaseOrganizationInput {
  organizationName: string;
  organizationSlug: string;
  allowedEmailDomains?: string[];
  ownerEmail: string;
  ownerName: string;
  ownerPassword: string;
}

export interface SeedBaseOrganizationResult {
  organizationId: string;
  organizationSlug: string;
  ownerId: string;
  ownerEmail: string;
  ownerCreated: boolean;
}

export type DemoMemberKey = "owner" | "admin" | "member" | "viewer";

export interface DemoAccount {
  email: string;
  name: string;
  role: DemoMemberKey;
  password: string;
}

export interface SeedDemoOrganizationInput extends SeedBaseOrganizationInput {
  demoEmailDomain?: string;
  demoPassword?: string;
  includePerformanceBoard?: boolean;
}

export interface SeedDemoCounts {
  users: number;
  projects: number;
  boards: number;
  lists: number;
  cards: number;
  labels: number;
  comments: number;
  checklistItems: number;
  notifications: number;
  activities: number;
}

export interface SeedDemoOrganizationResult extends SeedBaseOrganizationResult {
  counts: SeedDemoCounts;
  demoAccounts: DemoAccount[];
}

export interface ResetDemoOrganizationResult {
  organizationSlug: string;
  organizationDeleted: boolean;
  usersDeleted: number;
}

interface DemoLabel {
  name: string;
  color: string;
}

interface DemoComment {
  author: DemoMemberKey;
  body: string;
  mentions?: DemoMemberKey[];
}

interface DemoChecklistItem {
  content: string;
  done?: boolean;
}

interface DemoSubtask {
  title: string;
  assignee?: DemoMemberKey;
  done?: boolean;
}

interface DemoCard {
  key: string;
  list: string;
  title: string;
  description?: string;
  labels?: string[];
  assignees?: DemoMemberKey[];
  dueInDays?: number;
  done?: boolean;
  comments?: DemoComment[];
  checklist?: DemoChecklistItem[];
  subtasks?: DemoSubtask[];
}

interface DemoBoard {
  key: string;
  name: string;
  description: string;
  backgroundPreset: "ocean" | "sunset" | "forest" | "plum" | "slate" | "sand";
  lists: string[];
  labels?: DemoLabel[];
  cards: DemoCard[];
}

interface DemoProject {
  key: string;
  name: string;
  description: string;
  archived?: boolean;
  boards: DemoBoard[];
}

const DEMO_TIMEZONE = "Asia/Jakarta";

const DEMO_LABELS: DemoLabel[] = [
  { name: "Bug", color: "red" },
  { name: "Fitur", color: "blue" },
  { name: "Desain", color: "violet" },
  { name: "Dokumentasi", color: "slate" },
  { name: "Mendesak", color: "orange" },
];

const DEMO_PROJECTS: DemoProject[] = [
  {
    key: "WEB",
    name: "Website Redesign",
    description: "Perombakan situs pemasaran dan halaman harga untuk peluncuran Q1.",
    boards: [
      {
        key: "WEB-BOARD",
        name: "Website Redesign",
        description: "Papan kerja utama tim produk dan desain untuk rilis situs baru.",
        backgroundPreset: "ocean",
        lists: ["Backlog", "To Do", "In Progress", "Review", "Done"],
        labels: DEMO_LABELS,
        cards: [
          {
            key: "web-riset",
            list: "Backlog",
            title: "Riset kebutuhan pengguna baru",
            description: "Wawancarai lima calon pengguna dan rangkum temuan menjadi satu halaman.",
            labels: ["Desain"],
            assignees: ["member"],
            dueInDays: 14,
          },
          {
            key: "web-audit",
            list: "Backlog",
            title: "Audit halaman landing lama",
            description: "Catat halaman yang perlu dipensiunkan setelah rilis situs baru.",
            labels: ["Dokumentasi"],
            dueInDays: 7,
          },
          {
            key: "web-ia",
            list: "To Do",
            title: "Susun information architecture",
            description: "Petakan navigasi utama, subhalaman, dan alur konversi.",
            labels: ["Desain"],
            assignees: ["admin"],
            dueInDays: 3,
            checklist: [
              { content: "Inventaris halaman lama", done: true },
              { content: "Sketsa navigasi baru" },
              { content: "Review bersama owner" },
            ],
          },
          {
            key: "web-kontras",
            list: "To Do",
            title: "Perbaiki kontras tombol utama",
            description:
              "Naikkan kontras tombol primary ke minimal WCAG AA di light dan dark mode.",
            labels: ["Bug", "Mendesak"],
            assignees: ["owner", "member"],
            dueInDays: 0,
          },
          {
            key: "web-hero",
            list: "In Progress",
            title: "Desain hero section",
            description:
              "Buat dua opsi hero dengan headline yang bisa diuji A/B.\n\n- Opsi A: fokus produktivitas\n- Opsi B: fokus kolaborasi",
            labels: ["Desain", "Fitur"],
            assignees: ["member"],
            dueInDays: 2,
            comments: [
              {
                author: "admin",
                body: "Opsi B lebih sesuai dengan pesan peluncuran. Tolong siapkan versi mobile-nya.",
                mentions: ["member"],
              },
              {
                author: "member",
                body: "Siap, versi mobile saya unggah besok pagi.",
              },
            ],
            checklist: [
              { content: "Wireframe desktop", done: true },
              { content: "Mockup mobile" },
              { content: "Ekspor aset untuk engineering" },
            ],
          },
          {
            key: "web-nav",
            list: "In Progress",
            title: "Implementasi navigasi responsif",
            description: "Ganti menu lama dengan sheet mobile yang mengelola fokus keyboard.",
            labels: ["Fitur"],
            assignees: ["admin"],
            dueInDays: -1,
            subtasks: [
              { title: "Buat komponen sheet mobile", assignee: "admin", done: true },
              { title: "Tambahkan skip link dan focus trap", assignee: "admin" },
            ],
          },
          {
            key: "web-copy",
            list: "Review",
            title: "Review copy halaman harga",
            description: "Pastikan copy bahasa Indonesia dan Inggris konsisten.",
            labels: ["Dokumentasi"],
            dueInDays: 5,
            comments: [
              {
                author: "owner",
                body: "Bagian FAQ sudah oke. Tinggal cek klaim diskon tahunan.",
              },
            ],
          },
          {
            key: "web-changelog",
            list: "Done",
            title: "Publikasikan changelog rilis",
            description: "Rilis catatan perubahan untuk pelanggan dan tim internal.",
            labels: ["Dokumentasi"],
            done: true,
          },
          {
            key: "web-analytics",
            list: "Done",
            title: "Setup analytics event",
            description: "Kirim event pendaftaran, login, dan pembuatan proyek pertama.",
            labels: ["Fitur"],
            assignees: ["admin"],
            done: true,
          },
        ],
      },
    ],
  },
  {
    key: "MOB",
    name: "Mobile App Launch",
    description: "Aplikasi mobile pendamping untuk notifikasi dan pembaruan board di perjalanan.",
    boards: [
      {
        key: "MOB-SPRINT",
        name: "Mobile Sprint 1",
        description:
          "Sprint pertama aplikasi mobile: autentikasi, feed notifikasi, dan board ringkas.",
        backgroundPreset: "sunset",
        lists: ["Backlog", "In Progress", "Review", "Done"],
        labels: DEMO_LABELS,
        cards: [
          {
            key: "mob-auth",
            list: "Backlog",
            title: "Rancang alur login biometrik",
            description: "Tentukan fallback ke password bila biometrik tidak tersedia.",
            labels: ["Desain"],
            assignees: ["member"],
            dueInDays: 10,
          },
          {
            key: "mob-push",
            list: "In Progress",
            title: "Integrasikan push notification",
            description: "Gunakan token perangkat yang dicabut saat logout.",
            labels: ["Fitur", "Mendesak"],
            assignees: ["admin"],
            dueInDays: 4,
          },
          {
            key: "mob-board",
            list: "Review",
            title: "Board ringkas untuk layar kecil",
            description: "Pastikan card tetap bisa dibuka dan dipindah dengan satu tangan.",
            labels: ["Fitur"],
            assignees: ["member"],
            dueInDays: 6,
            comments: [
              {
                author: "owner",
                body: "Target sentuh 44px sudah terpenuhi. Lanjut ke uji perangkat nyata.",
                mentions: ["member"],
              },
            ],
          },
          {
            key: "mob-release",
            list: "Done",
            title: "Siapkan build beta internal",
            description: "Build beta dibagikan ke tim lewat TestFlight.",
            labels: ["Fitur"],
            done: true,
          },
        ],
      },
    ],
  },
  {
    key: "OPS",
    name: "Operasional Tim",
    description: "Rutinitas mingguan, onboarding, dan kesiapan operasi tim internal.",
    boards: [
      {
        key: "OPS-WEEKLY",
        name: "Weekly Ops",
        description: "Pekerjaan operasional yang berulang setiap minggu.",
        backgroundPreset: "forest",
        lists: ["To Do", "Doing", "Done"],
        labels: DEMO_LABELS,
        cards: [
          {
            key: "ops-onboarding",
            list: "To Do",
            title: "Perbarui checklist onboarding",
            description: "Tambahkan langkah akses repositori dan rotasi kredensial lokal.",
            labels: ["Dokumentasi"],
            assignees: ["admin"],
            dueInDays: 3,
          },
          {
            key: "ops-rotasi",
            list: "Doing",
            title: "Rotasi kredensial demo",
            description: "Ganti password akun demo setelah sesi presentasi klien.",
            labels: ["Mendesak"],
            assignees: ["owner"],
            dueInDays: 1,
          },
          {
            key: "ops-retro",
            list: "Done",
            title: "Catat hasil retrospektif sprint",
            description: "Ringkas keputusan dan action item di dokumen tim.",
            labels: ["Dokumentasi"],
            done: true,
          },
        ],
      },
    ],
  },
  {
    key: "ARC",
    name: "Legacy Archive",
    description: "Proyek lama yang diarsipkan setelah migrasi ke workspace baru.",
    archived: true,
    boards: [
      {
        key: "ARC-BOARD",
        name: "Arsip 2024",
        description: "Papan historis untuk referensi.",
        backgroundPreset: "slate",
        lists: ["To Do", "Done"],
        labels: DEMO_LABELS,
        cards: [
          {
            key: "arc-migrasi",
            list: "Done",
            title: "Migrasi data pelanggan lama",
            description: "Data pelanggan lama dipindahkan ke workspace baru.",
            labels: ["Dokumentasi"],
            done: true,
          },
        ],
      },
    ],
  },
];

const PERFORMANCE_PROJECT = {
  key: "PERF",
  name: "Performance Lab",
  description: "Data sintetis untuk menguji performa board dan pencarian.",
  boardKey: "PERF-BOARD",
  boardName: "500 Card Stress Test",
  listNames: ["Inbox", "Backlog", "To Do", "In Progress", "Done"],
  cardsPerList: 100,
} as const;

function stableSeedId(kind: string, ...parts: string[]): string {
  const digest = createHash("sha1")
    .update(["kerjain-aja-dulu-seed", kind, ...parts].join(":"))
    .digest("hex");

  return `${digest.slice(0, 8)}-${digest.slice(8, 12)}-5${digest.slice(13, 16)}-8${digest.slice(
    17,
    20,
  )}-${digest.slice(20, 32)}`;
}

function assertNonProduction(operation: string): void {
  if (process.env["NODE_ENV"] === "production") {
    throw new Error(`${operation} cannot run in production.`);
  }
}

function addDays(days: number): Date {
  const date = new Date();

  date.setUTCHours(12, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);

  return date;
}

type DemoEmailInput = Pick<SeedDemoOrganizationInput, "ownerEmail" | "demoEmailDomain">;

function accountEmails(input: DemoEmailInput): Record<DemoMemberKey, string> {
  const domain = input.demoEmailDomain ?? "kerjain-aja-dulu.local";

  return {
    owner: input.ownerEmail,
    admin: `admin@${domain}`,
    member: `member@${domain}`,
    viewer: `viewer@${domain}`,
  };
}

function demoPassword(input: SeedDemoOrganizationInput): string {
  return input.demoPassword ?? input.ownerPassword;
}

function demoAccounts(input: SeedDemoOrganizationInput): DemoAccount[] {
  const emails = accountEmails(input);
  const password = demoPassword(input);

  return [
    { email: emails.owner, name: input.ownerName, role: "owner", password: input.ownerPassword },
    { email: emails.admin, name: "Admin Demo", role: "admin", password },
    { email: emails.member, name: "Member Demo", role: "member", password },
    { email: emails.viewer, name: "Viewer Demo", role: "viewer", password },
  ];
}

async function upsertMembership(
  organizationId: string,
  userId: string,
  role: MembershipRole,
): Promise<void> {
  await prisma.membership.upsert({
    where: { organizationId_userId: { organizationId, userId } },
    update: { role, status: "active" },
    create: { organizationId, userId, role, status: "active" },
  });
}

/**
 * Seeds a deterministic demo workspace: four accounts, several projects,
 * labels, cards, comments, checklists, subtasks, notifications, and an
 * optional 500-card board for performance checks.
 *
 * Running the function repeatedly updates the same rows instead of creating
 * duplicates. All generated identifiers are derived from the organization id
 * and stable keys, so E2E fixtures can rely on them.
 */
export async function seedDemoOrganization(
  input: SeedDemoOrganizationInput,
): Promise<SeedDemoOrganizationResult> {
  assertNonProduction("Demo seed");

  const base = await seedBaseOrganization(input);
  const passwordHashes = new Map<string, string>();
  const users = {} as Record<DemoMemberKey, { id: string; email: string }>;

  for (const account of demoAccounts(input)) {
    const passwordHash =
      passwordHashes.get(account.password) ?? (await hashPassword(account.password));
    passwordHashes.set(account.password, passwordHash);

    const user = await prisma.user.upsert({
      where: { email: account.email },
      update: {
        name: account.name,
        passwordHash,
        emailVerifiedAt: new Date(),
        locale: "id",
        timezone: DEMO_TIMEZONE,
      },
      create: {
        email: account.email,
        name: account.name,
        passwordHash,
        emailVerifiedAt: new Date(),
        locale: "id",
        timezone: DEMO_TIMEZONE,
      },
    });

    await upsertMembership(base.organizationId, user.id, account.role);
    users[account.role] = { id: user.id, email: user.email };
  }

  const counts: SeedDemoCounts = {
    users: 0,
    projects: 0,
    boards: 0,
    lists: 0,
    cards: 0,
    labels: 0,
    comments: 0,
    checklistItems: 0,
    notifications: 0,
    activities: 0,
  };

  const projectIds = new Map<string, string>();
  const boardIds = new Map<string, string>();
  const listIds = new Map<string, string>();
  const cardIds = new Map<string, string>();

  for (const project of DEMO_PROJECTS) {
    const projectId = stableSeedId("project", base.organizationId, project.key);

    const projectRecord = await prisma.project.upsert({
      where: { organizationId_key: { organizationId: base.organizationId, key: project.key } },
      update: {
        name: project.name,
        description: project.description,
        archivedAt: project.archived ? addDays(-30) : null,
        deletedAt: null,
      },
      create: {
        id: projectId,
        organizationId: base.organizationId,
        name: project.name,
        key: project.key,
        description: project.description,
        archivedAt: project.archived ? addDays(-30) : null,
        createdById: users.owner.id,
      },
    });
    projectIds.set(project.key, projectRecord.id);
    counts.projects += 1;

    for (const board of project.boards) {
      const boardId = stableSeedId("board", base.organizationId, project.key, board.key);

      const boardRecord = await prisma.board.upsert({
        where: { id: boardId },
        update: {
          projectId: projectRecord.id,
          name: board.name,
          description: board.description,
          backgroundPreset: board.backgroundPreset,
          archivedAt: null,
          deletedAt: null,
        },
        create: {
          id: boardId,
          organizationId: base.organizationId,
          projectId: projectRecord.id,
          name: board.name,
          description: board.description,
          backgroundPreset: board.backgroundPreset,
          createdById: users.owner.id,
        },
      });
      boardIds.set(`${project.key}:${board.key}`, boardRecord.id);
      counts.boards += 1;

      for (const [listIndex, listName] of board.lists.entries()) {
        const listId = stableSeedId("list", base.organizationId, board.key, listName);

        await prisma.list.upsert({
          where: { id: listId },
          update: { name: listName, position: rebalancedPosition(listIndex), archivedAt: null },
          create: {
            id: listId,
            organizationId: base.organizationId,
            boardId: boardRecord.id,
            name: listName,
            position: rebalancedPosition(listIndex),
          },
        });
        listIds.set(`${board.key}:${listName}`, listId);
        counts.lists += 1;
      }

      const labels = {} as Record<string, string>;

      for (const label of board.labels ?? []) {
        const existing = await prisma.label.findUnique({
          where: { boardId_name: { boardId: boardRecord.id, name: label.name } },
          select: { id: true },
        });
        const labelId =
          existing?.id ?? stableSeedId("label", base.organizationId, board.key, label.name);

        await prisma.label.upsert({
          where: { id: labelId },
          update: { color: label.color, name: label.name },
          create: {
            id: labelId,
            organizationId: base.organizationId,
            boardId: boardRecord.id,
            name: label.name,
            color: label.color,
          },
        });
        labels[label.name] = labelId;
        counts.labels += 1;
      }

      for (const [cardIndex, card] of board.cards.entries()) {
        const listId = listIds.get(`${board.key}:${card.list}`);

        if (!listId) {
          throw new Error(`Unknown demo list "${card.list}" for board ${board.key}.`);
        }

        const cardId = stableSeedId("card", base.organizationId, board.key, card.key);

        await prisma.card.upsert({
          where: { id: cardId },
          update: {
            boardId: boardRecord.id,
            listId,
            isSubtask: false,
            parentCardId: null,
            title: card.title,
            description: card.description ?? null,
            position: rebalancedPosition(cardIndex),
            dueDate: card.dueInDays === undefined ? null : addDays(card.dueInDays),
            completedAt: card.done ? addDays(-2) : null,
            deletedAt: null,
          },
          create: {
            id: cardId,
            organizationId: base.organizationId,
            boardId: boardRecord.id,
            listId,
            title: card.title,
            description: card.description ?? null,
            position: rebalancedPosition(cardIndex),
            dueDate: card.dueInDays === undefined ? null : addDays(card.dueInDays),
            completedAt: card.done ? addDays(-2) : null,
            createdById: users.owner.id,
          },
        });
        cardIds.set(`${board.key}:${card.key}`, cardId);
        counts.cards += 1;

        for (const assignee of card.assignees ?? []) {
          const user = users[assignee];

          await prisma.cardAssignee.upsert({
            where: { cardId_userId: { cardId, userId: user.id } },
            update: {},
            create: {
              cardId,
              userId: user.id,
              organizationId: base.organizationId,
            },
          });
        }

        for (const labelName of card.labels ?? []) {
          const labelId = labels[labelName];

          if (!labelId) {
            throw new Error(`Unknown demo label "${labelName}" for board ${board.key}.`);
          }

          await prisma.cardLabel.upsert({
            where: { cardId_labelId: { cardId, labelId } },
            update: {},
            create: { cardId, labelId, organizationId: base.organizationId },
          });
        }

        for (const [commentIndex, comment] of (card.comments ?? []).entries()) {
          const author = users[comment.author];
          const mentionIds = (comment.mentions ?? []).map((mention) => users[mention].id);
          const commentId = stableSeedId("comment", cardId, `${commentIndex}`);

          await prisma.comment.upsert({
            where: { id: commentId },
            update: {
              body: comment.body,
              mentions: mentionIds,
              deletedAt: null,
            },
            create: {
              id: commentId,
              organizationId: base.organizationId,
              cardId,
              authorId: author.id,
              body: comment.body,
              mentions: mentionIds,
            },
          });
          counts.comments += 1;
        }

        for (const [itemIndex, item] of (card.checklist ?? []).entries()) {
          const itemId = stableSeedId("checklist", cardId, `${itemIndex}`);

          await prisma.checklistItem.upsert({
            where: { id: itemId },
            update: {
              content: item.content,
              position: rebalancedPosition(itemIndex),
              completedAt: item.done ? addDays(-1) : null,
            },
            create: {
              id: itemId,
              organizationId: base.organizationId,
              cardId,
              content: item.content,
              position: rebalancedPosition(itemIndex),
              completedAt: item.done ? addDays(-1) : null,
            },
          });
          counts.checklistItems += 1;
        }

        for (const [subtaskIndex, subtask] of (card.subtasks ?? []).entries()) {
          const subtaskId = stableSeedId("subtask", cardId, `${subtaskIndex}`);

          await prisma.card.upsert({
            where: { id: subtaskId },
            update: {
              title: subtask.title,
              listId,
              parentCardId: cardId,
              isSubtask: true,
              position: rebalancedPosition(900 + subtaskIndex),
              completedAt: subtask.done ? addDays(-1) : null,
              deletedAt: null,
            },
            create: {
              id: subtaskId,
              organizationId: base.organizationId,
              boardId,
              listId,
              parentCardId: cardId,
              isSubtask: true,
              title: subtask.title,
              description: null,
              position: rebalancedPosition(900 + subtaskIndex),
              completedAt: subtask.done ? addDays(-1) : null,
              createdById: users.owner.id,
            },
          });
          counts.cards += 1;

          if (subtask.assignee) {
            await prisma.cardAssignee.upsert({
              where: { cardId_userId: { cardId: subtaskId, userId: users[subtask.assignee].id } },
              update: {},
              create: {
                cardId: subtaskId,
                userId: users[subtask.assignee].id,
                organizationId: base.organizationId,
              },
            });
          }
        }

        await prisma.activity.upsert({
          where: { eventId: stableSeedId("activity", cardId, "created") },
          update: {},
          create: {
            id: stableSeedId("activity-row", cardId, "created"),
            eventId: stableSeedId("activity", cardId, "created"),
            organizationId: base.organizationId,
            boardId,
            cardId,
            actorId: users.owner.id,
            verb: "card.created",
            entityType: "card",
            entityId: cardId,
            metadata: {},
          },
        });
        counts.activities += 1;
      }
    }
  }

  const mainProjectId = projectIds.get("WEB");
  const mainBoardId = boardIds.get("WEB:WEB-BOARD");

  if (mainProjectId && mainBoardId) {
    await prisma.projectFavorite.upsert({
      where: { projectId_userId: { projectId: mainProjectId, userId: users.owner.id } },
      update: {},
      create: { projectId: mainProjectId, userId: users.owner.id },
    });
    await prisma.boardFavorite.upsert({
      where: { boardId_userId: { boardId: mainBoardId, userId: users.owner.id } },
      update: {},
      create: { boardId: mainBoardId, userId: users.owner.id },
    });
  }

  for (const account of demoAccounts(input)) {
    const user = users[account.role];

    await prisma.userPreference.upsert({
      where: { userId: user.id },
      update: { locale: "id" },
      create: { userId: user.id, locale: "id", theme: "system" },
    });
  }

  const heroCardId = cardIds.get("WEB-BOARD:web-hero");
  const navCardId = cardIds.get("WEB-BOARD:web-nav");

  if (heroCardId && mainBoardId && navCardId) {
    const notifications: Prisma.NotificationCreateManyInput[] = [
      {
        id: stableSeedId("notification", base.organizationId, "mention"),
        organizationId: base.organizationId,
        userId: users.member.id,
        type: "mention",
        title: "Anda disebut di Website Redesign",
        body: "Admin menyebut Anda pada card Desain hero section.",
        data: { boardId: mainBoardId, cardId: heroCardId },
        dedupeKey: stableSeedId("notification-dedupe", base.organizationId, "mention"),
      },
      {
        id: stableSeedId("notification", base.organizationId, "assignment"),
        organizationId: base.organizationId,
        userId: users.member.id,
        type: "assignment",
        title: "Card baru untuk Anda",
        body: "Anda ditugaskan pada card Implementasi navigasi responsif.",
        data: { boardId: mainBoardId, cardId: navCardId },
        dedupeKey: stableSeedId("notification-dedupe", base.organizationId, "assignment"),
        readAt: addDays(-1),
      },
    ];

    for (const notification of notifications) {
      await prisma.notification.upsert({
        where: { dedupeKey: notification.dedupeKey as string },
        update: {
          title: notification.title,
          body: notification.body,
          data: notification.data,
          readAt: notification.readAt ?? null,
        },
        create: notification,
      });
      counts.notifications += 1;
    }

    for (const [index, [author, body, verb]] of (
      [
        ["admin", "Menambahkan checklist desain hero.", "card.updated"],
        ["member", "Mengunggah mockup mobile versi awal.", "card.updated"],
      ] as const
    ).entries()) {
      const eventId = stableSeedId("activity", heroCardId, `demo-${index}`);

      await prisma.activity.upsert({
        where: { eventId },
        update: {},
        create: {
          id: stableSeedId("activity-row", heroCardId, `demo-${index}`),
          eventId,
          organizationId: base.organizationId,
          boardId: mainBoardId,
          cardId: heroCardId,
          actorId: users[author].id,
          verb,
          entityType: "card",
          entityId: heroCardId,
          metadata: { summary: body },
        },
      });
      counts.activities += 1;
    }
  }

  if (input.includePerformanceBoard !== false) {
    const projectId = stableSeedId("project", base.organizationId, PERFORMANCE_PROJECT.key);
    const boardId = stableSeedId("board", base.organizationId, PERFORMANCE_PROJECT.boardKey);

    const projectRecord = await prisma.project.upsert({
      where: {
        organizationId_key: { organizationId: base.organizationId, key: PERFORMANCE_PROJECT.key },
      },
      update: { name: PERFORMANCE_PROJECT.name, description: PERFORMANCE_PROJECT.description },
      create: {
        id: projectId,
        organizationId: base.organizationId,
        name: PERFORMANCE_PROJECT.name,
        key: PERFORMANCE_PROJECT.key,
        description: PERFORMANCE_PROJECT.description,
        createdById: users.owner.id,
      },
    });
    counts.projects += 1;

    await prisma.board.upsert({
      where: { id: boardId },
      update: {
        projectId: projectRecord.id,
        name: PERFORMANCE_PROJECT.boardName,
        description: "Board sintetis dengan 500 card untuk uji performa.",
        backgroundPreset: "slate",
        archivedAt: null,
        deletedAt: null,
      },
      create: {
        id: boardId,
        organizationId: base.organizationId,
        projectId: projectRecord.id,
        name: PERFORMANCE_PROJECT.boardName,
        description: "Board sintetis dengan 500 card untuk uji performa.",
        backgroundPreset: "slate",
        createdById: users.owner.id,
      },
    });
    counts.boards += 1;

    for (const [listIndex, listName] of PERFORMANCE_PROJECT.listNames.entries()) {
      const listId = stableSeedId(
        "list",
        base.organizationId,
        PERFORMANCE_PROJECT.boardKey,
        listName,
      );

      await prisma.list.upsert({
        where: { id: listId },
        update: { name: listName, position: rebalancedPosition(listIndex), archivedAt: null },
        create: {
          id: listId,
          organizationId: base.organizationId,
          boardId,
          name: listName,
          position: rebalancedPosition(listIndex),
        },
      });
      counts.lists += 1;

      const cards: Prisma.CardCreateManyInput[] = Array.from(
        { length: PERFORMANCE_PROJECT.cardsPerList },
        (_, cardIndex) => ({
          id: stableSeedId("perf-card", base.organizationId, listName, `${cardIndex}`),
          organizationId: base.organizationId,
          boardId,
          listId,
          title: `${listName} task ${cardIndex + 1}`,
          description: `Synthetic card ${cardIndex + 1} in ${listName} for load and snapshot tests.`,
          position: rebalancedPosition(cardIndex),
          createdById: users.owner.id,
        }),
      );

      await prisma.card.createMany({ data: cards, skipDuplicates: true });
    }

    counts.cards += await prisma.card.count({ where: { boardId } });
  }

  counts.users = demoAccounts(input).length;

  return {
    ...base,
    counts,
    demoAccounts: demoAccounts(input),
  };
}

/**
 * Removes the demo organization and its seeded demo users. Only rows created by
 * the seed are targeted; any other tenant is left untouched.
 */
export async function resetDemoOrganization(
  input: Pick<SeedDemoOrganizationInput, "organizationSlug" | "ownerEmail" | "demoEmailDomain">,
): Promise<ResetDemoOrganizationResult> {
  assertNonProduction("Demo reset");

  const emails = Object.values(accountEmails(input));
  const organization = await findOrganizationBySlug(input.organizationSlug);
  const usersDeleted = await prisma.user.deleteMany({
    where: { email: { in: emails } },
  });

  if (!organization) {
    return {
      organizationSlug: input.organizationSlug,
      organizationDeleted: false,
      usersDeleted: usersDeleted.count,
    };
  }

  await prisma.organization.delete({ where: { id: organization.id } });

  return {
    organizationSlug: input.organizationSlug,
    organizationDeleted: true,
    usersDeleted: usersDeleted.count,
  };
}

export async function seedBaseOrganization(
  input: SeedBaseOrganizationInput,
): Promise<SeedBaseOrganizationResult> {
  const organization = await ensureOrganization({
    name: input.organizationName,
    slug: input.organizationSlug,
    allowedEmailDomains: input.allowedEmailDomains ?? [],
  });

  let owner = await findUserByEmail(input.ownerEmail);
  const ownerCreated = !owner;

  if (!owner) {
    owner = await createUser({
      email: input.ownerEmail,
      name: input.ownerName,
      passwordHash: await hashPassword(input.ownerPassword),
    });
  }

  await ensureMembership(createTenantContext({ organizationId: organization.id }), {
    userId: owner.id,
    role: "owner",
    status: "active",
  });

  return {
    organizationId: organization.id,
    organizationSlug: organization.slug,
    ownerId: owner.id,
    ownerEmail: owner.email,
    ownerCreated,
  };
}

export async function resetBaseOrganization(slug: string): Promise<boolean> {
  const organization = await findOrganizationBySlug(slug);

  if (!organization) {
    return false;
  }

  await prisma.organization.delete({
    where: {
      id: organization.id,
    },
  });

  return true;
}
