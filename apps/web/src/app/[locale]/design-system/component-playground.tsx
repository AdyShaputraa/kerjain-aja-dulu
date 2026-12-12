"use client";

import { LogOut, Settings, Sparkles, UserRound } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";

function ComponentPlayground() {
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <article className="space-y-4 rounded-lg border border-border bg-card p-5 shadow-soft">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">Button dan Input</h3>
          <p className="text-sm text-muted-foreground">
            Variasi tombol, state disabled, dan input dengan label eksplisit.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Delete</Button>
          <Button variant="link">Link</Button>
          <Button disabled>Disabled</Button>
        </div>
        <div className="space-y-2">
          <label htmlFor="demo-email" className="text-sm font-medium">
            Email
          </label>
          <Input
            id="demo-email"
            type="email"
            placeholder="nama@perusahaan.com"
            autoComplete="email"
          />
          <p className="text-xs text-muted-foreground">
            Label terhubung lewat id, focus ring terlihat, dan placeholder bukan pengganti label.
          </p>
        </div>
      </article>

      <article className="space-y-4 rounded-lg border border-border bg-card p-5 shadow-soft">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">Dialog</h3>
          <p className="text-sm text-muted-foreground">
            Fokus masuk ke dialog, Esc menutup, dan judul terbaca screen reader.
          </p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button variant="outline">Open dialog</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Undang anggota tim</DialogTitle>
              <DialogDescription>
                Kirim undangan ke alamat email yang terdaftar di organisasi.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <label htmlFor="invite-email" className="text-sm font-medium">
                Email anggota
              </label>
              <Input id="invite-email" type="email" placeholder="rekan@perusahaan.com" />
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setDialogOpen(false)}>
                Batal
              </Button>
              <Button
                onClick={() => {
                  setDialogOpen(false);
                  toast.success("Undangan terkirim");
                }}
              >
                Kirim undangan
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </article>

      <article className="space-y-4 rounded-lg border border-border bg-card p-5 shadow-soft">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">Dropdown</h3>
          <p className="text-sm text-muted-foreground">
            Navigasi keyboard dengan panah, Enter untuk memilih, Esc untuk menutup.
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline">
              <UserRound aria-hidden="true" />
              Akun
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>Akun saya</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => toast("Profil dibuka")}>
              <UserRound aria-hidden="true" />
              Profil
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => toast("Pengaturan dibuka")}>
              <Settings aria-hidden="true" />
              Pengaturan
              <DropdownMenuShortcut>⌘,</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => toast.error("Keluar?")}>
              <LogOut aria-hidden="true" />
              Keluar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </article>

      <article className="space-y-4 rounded-lg border border-border bg-card p-5 shadow-soft">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">Toast</h3>
          <p className="text-sm text-muted-foreground">
            Notifikasi singkat untuk aksi yang berhasil atau gagal, dengan warna token.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() =>
              toast.success("Perubahan tersimpan", { description: "Proyek diperbarui." })
            }
          >
            <Sparkles aria-hidden="true" />
            Success toast
          </Button>
          <Button variant="outline" onClick={() => toast.error("Gagal menyimpan")}>
            Error toast
          </Button>
          <Button variant="outline" onClick={() => toast.info("Sinkronisasi berjalan")}>
            Info toast
          </Button>
        </div>
      </article>
    </div>
  );
}

export { ComponentPlayground };
