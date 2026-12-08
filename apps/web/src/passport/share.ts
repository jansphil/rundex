// Shareable Passport image (spec issue #18, user story 19): a canvas render
// of the logo grid plus the runner's name and the edition label, shared via
// the Web Share API when available, otherwise downloaded as a PNG.

import type { PassportBody } from "../lib/api";
import { editionHeading } from "../lib/text";

const CELL = 96;
const GAP = 12;
const COLS = 4;

async function loadLogo(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Renders the Passport as a PNG blob: header with runner name and edition
 * label, stamp count, and the logo grid (vivid stamps full-color, dull logos
 * grey/dimmed — same rule as the on-screen grid).
 */
export async function renderPassportImage(passport: PassportBody, runnerName: string): Promise<Blob> {
  const clubs = passport.clubs;
  const rows = Math.max(1, Math.ceil(clubs.length / COLS));
  const width = COLS * (CELL + GAP) + GAP;
  const headerHeight = 132;
  const height = headerHeight + rows * (CELL + GAP) + GAP;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available");

  const dark = document.documentElement.dataset.theme === "dark";
  ctx.fillStyle = dark ? "#16181d" : "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = dark ? "#f5f6f8" : "#16181d";
  ctx.font = "bold 28px system-ui, sans-serif";
  ctx.fillText(runnerName, GAP, 48);
  ctx.font = "20px system-ui, sans-serif";
  const edition = passport.edition;
  ctx.fillText(edition ? editionHeading(edition) : "rundex", GAP, 80);
  ctx.fillText(`${passport.collected}/${passport.total} stamps`, GAP, 110);

  await Promise.all(
    clubs.map(async (club, i) => {
      const x = GAP + (i % COLS) * (CELL + GAP);
      const y = headerHeight + Math.floor(i / COLS) * (CELL + GAP);
      ctx.fillStyle = dark ? "#262a31" : "#eef0f3";
      ctx.fillRect(x, y, CELL, CELL);
      const img = await loadLogo(club.logoUrl);
      if (img) {
        if (!club.stamped) {
          // Dull: grey/dimmed in both themes; vivid stamps stay full-color.
          ctx.save();
          ctx.globalAlpha = 0.35;
          ctx.filter = "grayscale(1)";
          ctx.drawImage(img, x, y, CELL, CELL);
          ctx.restore();
        } else {
          ctx.drawImage(img, x, y, CELL, CELL);
        }
      }
    })
  );

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))), "image/png");
  });
}

/** Shares the passport image, falling back to a PNG download. */
export async function sharePassport(passport: PassportBody, runnerName: string): Promise<void> {
  const blob = await renderPassportImage(passport, runnerName);
  const file = new File([blob], "rundex-passport.png", { type: "image/png" });
  const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void>; canShare?: (data: ShareData) => boolean };
  if (nav.share && nav.canShare && nav.canShare({ files: [file] })) {
    await nav.share({ files: [file], title: "My rundex passport", text: "Gotta run 'em all!" });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "rundex-passport.png";
  a.click();
  URL.revokeObjectURL(url);
}
