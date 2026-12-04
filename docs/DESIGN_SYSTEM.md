# Friendship On Hotel PMS — design system

## Brand and foundations
Preserve the existing charcoal, orange and white PMS identity. Use actual theme tokens and shared components from src/styles.css and current components as the implementation reference. Support light/dark modes and existing theme persistence. Use hotel logo/name appropriately; do not hardcode fallback branding over configured hotel identity. Orange is a brand accent, not every status.

## Layout
- Minimal, staff-first layouts; urgent operational issues first. Remove redundant copy and decorative cards, not useful context.
- Desktop sidebar and compact navbar; settings should avoid competing navigation columns. Role-specific mobile navigation, including housekeeping bottom navigation, stays usable.
- One primary CTA per view, aligned with page title; group filters, center booking tabs and show counts without horizontal filter overflow.
- Calendar full width, compact cells, collapsible floors, one intended scroll area and concise legend. Tables may scroll locally where necessary.
- Shared centered detail/payment/check-in dialogs; keep form actions reachable. On narrow screens use one safe scrolling region rather than clipping content.
- Mobile-first housekeeping with clear task priority and assignment, reachable actions, minimal header and adequate touch targets.

## Accessibility and feedback
Use semantic controls, explicit labels, text status with color, contrast, visible unobtrusive focus, keyboard operation, focus restoration and dialog focus trapping. Use approximately 44px touch targets where practical. Do not disable focus indicators. Distinguish loading, empty, zero, denied, partial and failed states. Use concise field errors and success feedback; preserve dismissed alerts and non-audio cues.

## Responsive acceptance
Review affected screens at 320/390/430/768/1440 CSS px and in both themes. No body overflow, clipped modals, redundant scrollbars or hidden actions. Use existing shared UI and scoped CSS; avoid unrelated redesigns. Check actual rendered UI rather than relying solely on typecheck.
