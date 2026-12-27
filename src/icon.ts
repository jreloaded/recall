// The Recall icon: an R of three stripes. The files in assets/ are made from these two drawings
// (up to 24 px the small one), so change them together
const draw = (width: number, x: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="#2a1709"/>` +
  // The inner svg cuts the stripes flat at the bottom
  `<svg width="64" height="55.7" fill="none" stroke-width="${width}">` +
  `<path d="M29.7 42.6L41.98 61.7" stroke="#ffe0a8"/><path d="M37.06 42.22L49.59 61.7" stroke="#ff9f3d"/><path d="M42.97 39.57L57.2 61.7" stroke="#e8542a"/>` +
  `<path d="M9.9 61.7V24Q9.9 10.6 23.3 10.6H33.6A16 16 0 0 1 33.6 42.6H${x}" stroke="#e8542a"/>` +
  `<path d="M16.3 61.7V24Q16.3 17 23.3 17H33.6A9.6 9.6 0 0 1 33.6 36.2H${x}" stroke="#ff9f3d"/>` +
  `<path d="M22.7 61.7V24Q22.7 23.4 23.3 23.4H33.6A3.2 3.2 0 0 1 33.6 29.8H${x}" stroke="#ffe0a8"/></svg></svg>`;

export const ICON = draw(5, 26.6);
// Thicker stripes, so they stay apart in a browser tab
export const ICON_SMALL = draw(6.6, 25.8);
