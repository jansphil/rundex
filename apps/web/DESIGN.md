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

<!-- impeccable:design-map -->
Name: rundex
Colors: primary: ink #6b3029; secondary: salmon #d88365; neutral: text #251d1d; primary: ink-deep #48201c; primary: ink-soft #713329; primary: signup-ink #4b251f; secondary: peach #f1bd86 (+14 more in the sidecar)
Fonts: Nunito Sans (display)
Spacing: guide-padding 21px, guide-step-gap 11px, list-column-gap 18px, list-column-gap-mobile 12px, page-gutter 28px, page-gutter-mobile 18px, passport-card-padding 30px (+1 more in the frontmatter)
Radius: folded 4px, control 9px, memento 14px, panel 16px, celebration 20px, pill 99px
Don't:
- Don't promote secondary map and Passport links to competing filled actions.
- Don't use a collected impression as the generic club logo.
- Don't apply the Passport shadow to ordinary list rows or detail sections.
Do:
- Do use the burgundy action color, warm surfaces, and existing type scale on new runner screens.
- Do keep run facts, directions, and upcoming runs easy to reach above the stamp memento.
- Do give each club’s artwork space and preserve its silhouette.
- Do pair visual stamp and progress states with readable text and keyboard focus.
Full: .impeccable/design-full.md (read a section when you need its detail)
