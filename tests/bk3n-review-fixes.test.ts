import { describe, expect, it } from "vitest";
import { assertUploadSize } from "@/lib/bk3n/photos";
import { photoTooLarge } from "@/components/bk3n/upload-rules";
import { closeAction } from "@/components/bk3n/popup-rules";
import { changedFields } from "@/components/admin/uauc-patch";

describe("unggahan terlalu besar → pesan ukuran yang jelas", () => {
  it("server menolak body > batas proxy dengan TOO_LARGE sebelum membaca form", () => {
    expect(() => assertUploadSize(String(12 * 1024 * 1024))).toThrow(expect.objectContaining({ code: "TOO_LARGE" }));
    expect(() => assertUploadSize(String(2 * 1024 * 1024))).not.toThrow();
    expect(() => assertUploadSize(null)).not.toThrow();
  });
  it("browser menolak foto yang gagal dikompres dan masih > 9 MB", () => {
    expect(photoTooLarge({ size: 12 * 1024 * 1024 })).toBe(true);
    expect(photoTooLarge({ size: 800 * 1024 })).toBe(false);
  });
});

describe("edit admin hanya mengirim field yang berubah", () => {
  const row = { status: "OPEN", validity: "PENDING", carousel_show: false, carousel_from: null, carousel_until: null } as const;
  it("ubah status saja tidak ikut mengirim validity lama (tidak mencabut bonus PIC lain)", () => {
    expect(changedFields(row, { status: "IN_PROGRESS", validity: "PENDING", show: false, from: "", until: "" })).toEqual({ status: "IN_PROGRESS" });
  });
  it("tanggal carousel dikirim bila diisi/berubah", () => {
    expect(changedFields(row, { status: "OPEN", validity: "VALID", show: true, from: "2027-01-04", until: "" })).toEqual({ validity: "VALID", carouselShow: true, carouselFrom: "2027-01-04" });
  });
});

describe("pop-up form tidak hilang karena sentuhan tak sengaja", () => {
  it("tap latar di tahap form diabaikan", () => expect(closeAction("form", true, "backdrop")).toBe("ignore"));
  it("Esc/× saat form sudah diisi minta konfirmasi", () => {
    expect(closeAction("form", true, "esc")).toBe("confirm");
    expect(closeAction("form", true, "x")).toBe("confirm");
  });
  it("form kosong atau tahap surat langsung tutup", () => {
    expect(closeAction("form", false, "x")).toBe("close");
    expect(closeAction("letter", false, "backdrop")).toBe("close");
  });
});
