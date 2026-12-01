---
name: wizpool-design
description: Design system guidelines for Wizpool following a minimal, refined dark aesthetic with subtle 1px borders, quiet surfaces, and clear typography.
---

# Wizpool Minimal & Refined Design System

## Mission
Design system guidelines for building clean, minimal, distraction-free user interfaces across the Wizpool web application and live draft suite.

---

## 1. Core Philosophy: Restraint, Clarity & Hierarchy

1. **Subdued Surfaces over Boxed Containers**:
   - Avoid nesting heavy colored boxes inside boxes.
   - Use unified, dark canvas surfaces with generous whitespace and clear spacing rhythm.
   - Separate content with fine 1px dividers (`rgba(255, 255, 255, 0.04)` to `rgba(255, 255, 255, 0.08)`) instead of heavy multi-colored borders.

2. **Purposeful Accent Moments**:
   - Reserve high-saturation colors (`#e79d30` gold / `#6768a9` purple) for primary actions, active selections, and critical status badges (e.g. Commissioner badge, Start Draft button).
   - Use emerald green (`#10b981`) exclusively for live presence and active real-time indicators.

3. **Restrained Typography**:
   - Maximize readability with standard title casing and clean font weights (400 regular, 500 medium, 600 semibold).
   - Avoid aggressive all-caps yelling text except for compact 10-11px micro-chips.

---

## 2. Design Tokens & Foundations

### Color Palette (CSS Variables)
Derived from `src/styles.css`:

```css
:root {
  /* Canvas & Backgrounds */
  --main-bg-color: #141517;          /* Deep calm dark ground */
  --card-bg-color: #1a1b1e;          /* Refined card & group surface */
  --surface-hover: rgba(255, 255, 255, 0.04);
  --bottom-menu-bg-color: #181918;

  /* Accent Colors */
  --primary-color: #6768a9;          /* Wizpool soft indigo / purple */
  --secondary-color: #e79d30;        /* Commissioner warm amber / gold */
  --third-color: #c7c9e1;            /* Soft lavender neutral */
  --fourth-color: #e9e9f3;           /* Crisp light neutral */
  --darkest-purple: #2c2266;         /* Deep background tint */

  /* Semantic State Colors */
  --success-color: #10b981;          /* Emerald green (online / ready) */
  --alert-color: #ff4d4d;            /* Crimson red (errors / warnings) */

  /* Typography Colors */
  --primary-text-color: #ffffff;     /* High contrast headings & primary text */
  --secondary-text-color: #9ca3af;   /* Soft slate for captions & metadata */
  --muted-text-color: #6b7280;       /* Muted tertiary labels */

  /* Inputs & Interactive */
  --input-bg-color: #242529;
  --input-border-color: rgba(255, 255, 255, 0.08);
  --input-border-focus: #6768a9;
  --primary-btn-bg-color: #6768a9;
  --primary-btn-hover: #58599a;

  /* Typography Fonts */
  --primary-text-font: 'Inter', 'Poppins', -apple-system, sans-serif;
  --secondary-text-font: 'Roboto', sans-serif;
  --mono-font: 'JetBrains Mono', monospace;
}
```

---

## 3. Component Anatomy & Layout Rules

### A. Surface Cards & Containers
- **Background**: `#1a1b1e` or `rgba(255, 255, 255, 0.02)`.
- **Borders**: 1px solid `rgba(255, 255, 255, 0.06)` (avoid 3px+ borders).
- **Corner Radius**: `12px` for main cards, `8px` for buttons and interactive controls, `4px` to `6px` for small chips.
- **Padding**: Generous `20px` to `24px` for cards, `12px` to `16px` for list rows.

### B. List Items & Roster Rows
- Prefer continuous card lists separated by thin 1px horizontal borders (`border-bottom: 1px solid rgba(255, 255, 255, 0.04)`) rather than isolated boxed bubbles.
- Numbers/ranks (#1, #2...) should use subtle secondary text (`#9ca3af`).
- Avatars: Clean circular chips (`28px` to `32px`) with subtle `rgba(255, 255, 255, 0.08)` fill.

### C. Buttons & Actions
- **Primary Action (e.g. Start Draft)**: Solid `#6768a9` or `#e79d30`, font-weight `600`, radius `8px`, subtle brightness filter on hover.
- **Secondary / Ghost Actions (e.g. Copy Link, Randomize)**: Transparent background with `1px solid rgba(255, 255, 255, 0.1)` and text `#d1d5db`.
- **Segmented Controls (e.g. Snake vs Linear)**: Compact `rgba(255, 255, 255, 0.04)` pill track with `rgba(255, 255, 255, 0.1)` active state.

### D. Badges & Indicators
- **Online Presence**: Small glowing dot (`width: 6px; height: 6px; border-radius: 50%; background-color: #10b981;`) alongside `#9ca3af` text.
- **Role Tags (Admin / You)**: Understated micro-chips with 10px-11px font and soft translucent backgrounds:
  - Admin: `color: #e79d30; background: rgba(231, 157, 48, 0.1);`
  - You: `color: #9ca3af; background: rgba(255, 255, 255, 0.06);`

---

## 4. Spacing Scale & Rhythm
Use standard 4px / 8px incremental grid:
- `4px`: Micro gap between inline chips and icons
- `8px`: Standard element gap inside controls
- `12px`: Internal element padding & list row spacing
- `16px` / `20px`: Card internal padding
- `24px` / `32px` / `40px`: Section & column layout separation

---

## 5. Rules: Do and Don't

### Do:
- Use quiet, unified card surfaces with subtle 1px borders.
- Keep typography clean, readable, and in natural sentence/title case.
- Group related settings into compact, clear horizontal rows.
- Ensure high contrast between text and background while using soft grays for metadata.

### Don't:
- Don't use heavy 4px solid borders or multi-colored outer strokes.
- Don't use aggressive high-saturation backgrounds across multiple containers simultaneously.
- Don't stack excessive decorative shadows or thick retro offset boxes.
- Don't force uppercase on regular headings and descriptions.
