---
name: rundex
description: A runner’s passport for a city-wide run club rally.
colors:
  ink: "#6b3029"
  ink-deep: "#48201c"
  ink-soft: "#713329"
  text: "#251d1d"
  muted: "#625b59"
  faint: "#79514c"
  paper: "#f4f3f2"
  card: "#ffffff"
  card-warm: "#eee3e1"
  card-blush: "#fff9f7"
  line: "#eee6e4"
  line-strong: "#e8dfdd"
  salmon: "#d88365"
  peach: "#f1bd86"
  blush: "#f2dedb"
  focus: "#e8a84e"
  selection: "#e8c5c0"
  progress-track: "#eadedc"
  signup-peach: "#f2c487"
  signup-peach-hover: "#ffdbab"
  signup-ink: "#4b251f"
typography:
  display:
    fontFamily: 'Nunito Sans, system-ui, -apple-system, "Segoe UI", sans-serif'
    fontSize: "4.4rem"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "-0.04em"
  headline:
    fontSize: "30px"
    fontWeight: 900
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  title:
    fontSize: "20px"
    lineHeight: 1.3
  run-title:
    fontSize: "17px"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  body:
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontSize: "14px"
    fontWeight: 700
  metadata:
    fontSize: "14px"
    lineHeight: 1.4
rounded:
  folded: "4px"
  control: "9px"
  memento: "14px"
  panel: "16px"
  celebration: "20px"
  pill: "99px"
spacing:
  guide-padding: "21px"
  guide-step-gap: "11px"
  list-column-gap: "18px"
  list-column-gap-mobile: "12px"
  page-gutter: "28px"
  page-gutter-mobile: "18px"
  passport-card-padding: "30px"
  passport-card-padding-mobile: "23px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.card}"
    rounded: "{rounded.control}"
    padding: "13px 20px"
  button-primary-hover:
    backgroundColor: "{colors.ink-deep}"
  button-secondary:
    backgroundColor: "{colors.card-warm}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
  button-welcome:
    backgroundColor: "{colors.signup-peach}"
    textColor: "{colors.signup-ink}"
    rounded: "{rounded.folded}"
    padding: "15px 20px"
  button-welcome-hover:
    backgroundColor: "{colors.signup-peach-hover}"
  text-field:
    backgroundColor: "{colors.card}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "12px 14px"
  brand-header:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    height: "78px"
  tag:
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "10px 15px"
  passport-card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.text}"
    rounded: "{rounded.panel}"
    padding: "{spacing.passport-card-padding}"
  passport-guide:
    backgroundColor: "{colors.card-warm}"
    textColor: "{colors.text}"
    rounded: "{rounded.panel}"
    padding: "{spacing.guide-padding}"
  run-row:
    textColor: "{colors.text}"
    padding: "20px 24px"
  run-row-hover:
    backgroundColor: "{colors.card-blush}"
  stamp-memento:
    backgroundColor: "{colors.card-blush}"
    textColor: "{colors.text}"
    rounded: "{rounded.memento}"
    padding: "12px 20px"
---

# Design System: rundex

## Overview

**Creative North Star** “A runner’s passport”

Rundex feels warm, welcoming, and practical. Burgundy ink and warm paper frame the parts of a city rally runners use most often. Club artwork and collected impressions carry the local character.

The welcome page and Passport use bold headlines and full-width burgundy. Once a runner opens a club or a run, the same typography and palette support a quieter page with clear dates, places, and next actions.

**Key characteristics**

- Burgundy, warm paper, and restrained peach accents.
- Rounded Nunito Sans with a clear difference between headings and supporting details.
- Original club logos and textured stamp impressions with distinct roles.
- Mostly flat surfaces with soft lift on the Passport and selected feature panels.

## Colors

### Primary

- **Burgundy ink** anchors the Passport hero, primary in-app buttons, links, and dates. Deep ink is the hover shade for filled actions. Soft ink is used for progress fill and the Passport guide’s prize note.

### Secondary

- **Peach and salmon** highlight display copy, small brand details, and welcome actions on burgundy. The signup button has its own peach pair for rest and hover.
- **Gold and dusty rose** mark interaction states. Gold provides the keyboard focus outline. Dusty rose is the text-selection background.

### Neutral

- **Warm paper** is the page background. White holds the passport and lists, warm rose backs the Passport guide, and pale blush marks a hovered row or stamp memento.
- **Charcoal** carries primary text. Muted brown-gray supports descriptions, date details, labels, and addresses. Faint ink is used on chevrons.
- **Warm dividers** group related content. Use the stronger divider for card outlines and section boundaries. The progress track is a separate muted fill.

## Typography

Use Nunito Sans across the interface. The available weights are 400, 600, 700, 800, and 900, with regular italic available. Brand and display text use the heavier weights and tighter tracking. Body copy keeps the default 16px size and relaxed line height.

- Use the responsive display scale for welcome and Passport headlines. The Passport headline starts at 2rem and reaches the display token at wide widths. The welcome headline has its own larger scale, up to 7rem.
- Detail titles use a 29–52px scale. Section headings are compact. The detail pages use 20px headings for meeting information, the club description, and upcoming runs.
- Run titles use the 17px bold style. Date and pace metadata sit below the title and host or meeting point.
- Uppercase and tracking suit short calendar labels and branding. Use sentence case for instructions, form labels, and navigation.

## Layout

The standard content column tops out at 1064px and detail pages at 940px. Horizontal gutters shrink from 28px to 18px at the phone breakpoint. The sticky white brand bar keeps the Rundex wordmark on the left and the PAOBU mark on the right.

The Passport pairs its stamp card with a smaller guide. The columns stack at 900px. At 720px, the run detail columns stack, row padding tightens, and the signup input and action stack. At 560px, the stamp grid shifts from four columns to two and scales the artwork within each slot.

Place the run date, time, facts, and directions before the stamp memento. On a club page, put the description and upcoming runs before stamp status. Within a run row, keep the date at the start, the title and details together, and the chevron at the end.

## Elevation & Depth

Most lists, guide panels, and detail content use tonal surfaces and dividers. The Passport and selected sign-in panels use a soft offset shadow. The collection confirmation is the strongest layer, with a dark scrim and a deeper offset shadow.

The celebratory stamp animation represents a newly collected impression. Row and stamp hover motion stays brief. Reduced-motion mode retains the visible stamp and progress feedback and suppresses the corresponding transitions and confetti.

## Shapes

Use the system’s soft rectangular corners for cards and everyday controls. Use the smaller radius for welcome signup controls, the broader one for the main panels, and the round treatment for short step markers, status tags, and club badges. The stamp itself retains the artwork silhouette.

## Components

### Buttons and fields

Use a filled burgundy button for the main in-app action and warm rose for secondary actions. Peach supports welcome signup on the dark hero. Use a white field with a visible label and warm border. Preserve the 3px gold focus outline with its offset for keyboard users. Submit buttons lower their opacity while disabled.

### Brand navigation and text links

The white brand bar provides a stable route home. Back links are short and use a left arrow. Underlined map and Passport links keep a secondary action visible without adding a filled button to a detail page.

### Passport card and guide

The white Passport card groups the edition, progress, and stamp grid. Keep the written count beside the progress bar so progress remains readable at a glance. The adjacent warm guide uses compact spacing and numbered steps. The prize note follows the sequence.

### Welcome guide and club carousel

The welcome page's **How it works** section shares its step titles and descriptions with the Passport guide. Use static white cards to illustrate the steps.

When the club cards overflow, place compact play/pause, previous, and next controls below the carousel. Fade the right edge into the paper background to signal that more clubs are available. Keep the carousel paused by default for runners who prefer reduced motion.

### Run rows and status tags

Use one linked row for the date, title, club or meeting point, time, distance, and pace. Omit optional values when absent. In a club’s own list, the meeting point can stand on its own because the page heading supplies the club context. Use a blush hover and a restrained chevron. Tags are outlined, pill-shaped labels for compact classifications.

### Stamp guide, impression, and memento

Use the original club logo in identifying headers and discovery rows. Use its dedicated stamp artwork for the guide and impression when available, with the logo silhouette as fallback. On paper, an uncollected stamp is a fixed charcoal guide. A collected stamp lays a textured ink impression over it with its stored tint, offset, and tilt. Keep the mark’s placement stable across revisits and include text status in the memento.

## Do's and Don'ts

- **Do** use the burgundy action color, warm surfaces, and existing type scale on new runner screens.
- **Do** keep run facts, directions, and upcoming runs easy to reach above the stamp memento.
- **Do** give each club’s artwork space and preserve its silhouette.
- **Do** pair visual stamp and progress states with readable text and keyboard focus.
- **Don't** promote secondary map and Passport links to competing filled actions.
- **Don't** use a collected impression as the generic club logo.
- **Don't** apply the Passport shadow to ordinary list rows or detail sections.

Implementation references are `@src/style.css`, `@src/App.tsx`, `@src/lib/rallySteps.ts`, `@src/passport/PassportHome.tsx`, `@src/RunRow.tsx`, `@src/ClubDetailView.tsx`, `@src/RunDetailView.tsx`, and `@src/passport/StampShape.tsx`.
