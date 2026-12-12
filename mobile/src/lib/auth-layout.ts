/**
 * Login and registration screens must fit the phone viewport exactly: the
 * customer never scrolls to reach the button. The hero gives the form the room
 * it needs, and while the keyboard is open the hero collapses to a slim bar so
 * the fields, the button and the help link stay on screen.
 */
export const LOGIN_FORM_BASE = 546;
export const LOGIN_FORM_MIN_SCALE = 0.62;
export const HERO_MIN = 118;
export const HERO_MAX = 246;
export const HERO_TYPING = 56;

export type LoginLayout = {
  heroHeight: number;
  scale: number;
  slogan: boolean;
  logoSize: number;
  titleSize: number;
  heroGap: number;
  bodyPad: number;
  subGap: number;
  registerTop: number;
  registerPad: number;
  registerGap: number;
  showRegister: boolean;
};

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/**
 * `extraForm` is extra fixed form height (e.g. the Google/Apple row) that the
 * hero gives up so everything still fits without scrolling.
 */
export function loginLayout(
  windowH: number,
  topInset = 0,
  bottomInset = 0,
  typing = false,
  extraForm = 0,
): LoginLayout {
  const usable = Math.max(0, (windowH || 0) - (topInset || 0) - (bottomInset || 0));

  if (typing) {
    return {
      heroHeight: HERO_TYPING,
      scale: 1,
      slogan: false,
      logoSize: 30,
      titleSize: 18,
      heroGap: 6,
      bodyPad: 10,
      subGap: 10,
      registerTop: 0,
      registerPad: 0,
      registerGap: 0,
      showRegister: false,
    };
  }

  const formBase = LOGIN_FORM_BASE + Math.max(0, extraForm || 0);
  const scale = clamp((usable - HERO_MIN) / formBase, LOGIN_FORM_MIN_SCALE, 1);
  const heroHeight = clamp(Math.round(usable - formBase * scale), HERO_MIN, HERO_MAX);

  return {
    heroHeight,
    scale,
    slogan: heroHeight >= 170,
    logoSize: heroHeight >= 210 ? 70 : heroHeight >= 150 ? 56 : 44,
    titleSize: heroHeight >= 210 ? 40 : heroHeight >= 150 ? 30 : 24,
    heroGap: heroHeight >= 210 ? 20 : 12,
    bodyPad: Math.round(32 * scale),
    subGap: Math.round(26 * scale),
    registerTop: Math.round(20 * scale),
    registerPad: Math.round(22 * scale),
    registerGap: Math.round(14 * scale),
    showRegister: true,
  };
}

/** True when the form plus `extraForm` still fits at the smallest scale (tiny screens drop optional rows). */
export function fitsExtraForm(windowH: number, topInset = 0, bottomInset = 0, extraForm = 0): boolean {
  const usable = Math.max(0, (windowH || 0) - (topInset || 0) - (bottomInset || 0));
  return usable >= HERO_MIN + (LOGIN_FORM_BASE + Math.max(0, extraForm)) * LOGIN_FORM_MIN_SCALE;
}
