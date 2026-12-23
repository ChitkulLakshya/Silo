/**
 * Every colour that changes with the device's theme. tailwind.config.js turns these into
 * classes such as `bg-surface`; useColors() gives the same values to icons.
 * Text colours keep a contrast of at least 4.5:1, which the end-to-end tests check.
 */
const light = {
  canvas: '#F8F9FA',
  surface: '#FFFFFF',
  raised: '#F3F4F6',
  line: '#E5E7EB',
  ink: '#111827',
  muted: '#4B5563',
  accent: '#0A56CF',
  'on-accent': '#FFFFFF',
  action: '#0F766E',
  'on-action': '#FFFFFF',
  danger: '#B91C1C',
  'danger-soft': '#FEF2F2',
  warning: '#78350F',
  'warning-soft': '#FEF3C7',
  star: '#B45309',
};

/** @type {typeof light} */
const dark = {
  canvas: '#0B0F17',
  surface: '#151B26',
  raised: '#232B3A',
  line: '#2B3446',
  ink: '#F3F4F6',
  muted: '#A9B2C1',
  accent: '#7DB0FF',
  'on-accent': '#0B1220',
  action: '#5EEAD4',
  'on-action': '#0B1220',
  danger: '#FCA5A5',
  'danger-soft': '#3B1518',
  warning: '#FCD34D',
  'warning-soft': '#3A2A0A',
  star: '#FBBF24',
};

module.exports = { light, dark };
