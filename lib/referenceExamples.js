// Reference photos for each AI-scan check and each per-unit form question,
// marked with the exact part to look at. Ported from the AED SmartX
// Inspector (inspector.aedsmartx.com, repo Aed-inspection-platform,
// frontend/src/lib/reference-examples.ts) together with its photos, which
// live here under /public/ref.
//
// Every photo is a 4:3 frame (1200 x 900) with no annotation burned in: the
// `focus` box (fractions of width/height) is drawn by <ReferenceFigure> as a
// spotlight, plus a magnifying loupe when the part is small.
//
// `models` uses the Inspector's model names; MODEL_NAME below maps this
// form's model values onto them. A photo tagged with models shows only for
// those models — never a green ZOLL to someone holding a blue Philips.

const PHILIPS = ['Philips FRx', 'Philips HS1'];

const FRX_BACK = '/ref/philips-frx-back.jpg';
const HS1_BACK = '/ref/philips-hs1-back.jpg';
const HS1_FRONT = '/ref/philips-hs1-front.jpg';
const FRX_PADS = '/ref/philips-frx-pads.jpg';
const ZOLL_FRONT = '/ref/zoll-aed-plus-pads-connected.jpg';
// Product shots, re-framed to the 4:3 white frame above.
const AED3_FRONT = '/ref/zoll-aed3-front.jpg';
const G3_FRONT = '/ref/powerheart-g3-front.jpg';
const G5_FRONT = '/ref/powerheart-g5-front.jpg';
// Photos of real units, from Action First Aid's inspection guides for each
// model (actionfirstaid.ca/aed-guide), cropped to the part each check needs.
const AED3_BACK = '/ref/zoll-aed3-back.jpg';
const G5_BACK = '/ref/powerheart-g5-back.jpg';
// Defibtech's own product shots, via its dealers, re-framed to 4:3.
const LIFELINES = ['Defibtech Lifeline', 'Defibtech Lifeline AUTO'];
const LIFELINE_SCREENED = ['Defibtech Lifeline VIEW', 'Defibtech Lifeline ECG'];
const LIFELINE_FRONT = '/ref/defibtech-lifeline-front.jpg';
const LIFELINE_AUTO_FRONT = '/ref/defibtech-lifeline-auto-front.jpg';
const LIFELINE_VIEW_FRONT = '/ref/defibtech-lifeline-view-front.jpg';
const LIFELINE_ECG_FRONT = '/ref/defibtech-lifeline-ecg-front.jpg';
// The VIEW / ECG status screen, drawn from Defibtech's manual: with the AED
// off, the middle button beside the screen shows the serial and the battery
// and pads dates, which on the unit itself face inwards.
const LIFELINE_STATUS = '/ref/defibtech-view-status-screen.svg';
// Dealer photos of real units and packs (aed.us, aedbrands.com, aedland.com,
// firstaiddistributions.com.au), re-framed to 4:3.
const LIFELINE_BACK = '/ref/defibtech-lifeline-back.jpg';
const VIEW_BACK = '/ref/defibtech-view-back.jpg';

export const REFERENCE_EXAMPLES = {
  serial_number: [
    {
      src: FRX_BACK,
      focus: { x: 0.3898, y: 0.7757, w: 0.1405, h: 0.1195 },
      caption: 'The “SN” label at the bottom of the back panel.',
      kind: 'neutral',
      models: ['Philips FRx'],
    },
    {
      src: HS1_BACK,
      focus: { x: 0.3808, y: 0.8011, w: 0.1479, h: 0.135 },
      caption: 'The “SN” label at the bottom of the back panel.',
      kind: 'neutral',
      models: ['Philips HS1'],
    },
    {
      src: '/ref/zoll-aed-plus-back.jpg',
      focus: { x: 0.2524, y: 0.5678, w: 0.2635, h: 0.1186 },
      caption: 'The barcode label on the back, just below the handle.',
      kind: 'neutral',
      models: ['Zoll AED Plus'],
    },
    {
      src: '/ref/zoll-aed3-back-serial.jpg',
      focus: { x: 0.3, y: 0.38, w: 0.33, h: 0.17 },
      caption: 'The serial number label on the back, just above the battery.',
      kind: 'neutral',
      models: ['Zoll AED 3'],
    },
    {
      src: '/ref/powerheart-g3-serial.jpg',
      focus: { x: 0.13, y: 0.37, w: 0.35, h: 0.14 },
      caption: 'The number beside “SN”, on the label on the underside.',
      kind: 'neutral',
      models: ['Zoll Powerheart G3'],
    },
    {
      src: '/ref/powerheart-g5-serial.jpg',
      focus: { x: 0.18, y: 0.26, w: 0.34, h: 0.1 },
      caption: 'The number beside “SN”, on the label on the back.',
      kind: 'neutral',
      models: ['Zoll Powerheart G5'],
    },
    {
      src: LIFELINE_STATUS,
      focus: { x: 0.25, y: 0.518, w: 0.417, h: 0.053 },
      caption: 'On the status screen (AED off, middle button pressed): the “AED S/N” line, not “Battery S/N”.',
      kind: 'neutral',
      models: LIFELINE_SCREENED,
      illustration: true,
    },
    {
      src: LIFELINE_BACK,
      focus: { x: 0.36, y: 0.25, w: 0.31, h: 0.2 },
      caption: 'The serial label is on the back, behind the pads package: slide the package out to see it. Lifeline shown.',
      kind: 'neutral',
      models: LIFELINES,
    },
    {
      src: VIEW_BACK,
      focus: { x: 0.47, y: 0.185, w: 0.105, h: 0.06 },
      caption: 'Or the “SN” label at the top of the back, not the “REF” label beside it. VIEW shown.',
      kind: 'neutral',
      models: LIFELINE_SCREENED,
    },
  ],

  // The two Philips units take different pads: the FRx uses SMART Pads II
  // (a grey case on a cable), the HS1 a clear cartridge that slides into the
  // front. Each owner is shown only their own.
  pads_expiry: [
    {
      src: FRX_PADS,
      focus: { x: 0.4648, y: 0.6642, w: 0.1148, h: 0.0667 },
      caption: 'SMART Pads II: the date beside the ⌛ on the label near the bottom of the case.',
      kind: 'neutral',
      models: ['Philips FRx'],
    },
    {
      src: '/ref/philips-hs1-pads.jpg',
      focus: { x: 0.4471, y: 0.6931, w: 0.115, h: 0.0668 },
      caption: 'Pads cartridge: the date beside the ⌛, just below the body diagram.',
      kind: 'neutral',
      models: ['Philips HS1'],
    },
    {
      src: '/ref/zoll-aed-plus-pads.jpg',
      focus: { x: 0.5152, y: 0.476, w: 0.1025, h: 0.048 },
      caption: 'CPR-D-padz box: the date beside the ⌛ on the front label.',
      kind: 'neutral',
      models: ['Zoll AED Plus'],
    },
    {
      src: '/ref/zoll-aed3-pads.jpg',
      focus: { x: 0.7, y: 0.5, w: 0.25, h: 0.11 },
      caption: 'CPR Uni-padz package: the date beside the ⌛.',
      kind: 'neutral',
      models: ['Zoll AED 3'],
    },
    {
      src: G3_FRONT,
      focus: { x: 0.448, y: 0.49, w: 0.115, h: 0.05 },
      caption: 'The pads’ date beside the ⌛, seen through the clear lid.',
      kind: 'neutral',
      models: ['Zoll Powerheart G3'],
    },
    {
      src: G5_FRONT,
      focus: { x: 0.405, y: 0.428, w: 0.125, h: 0.055 },
      caption: 'The expiry window on the lid: the pads’ date shows here.',
      kind: 'neutral',
      models: ['Zoll Powerheart G5'],
    },
    {
      src: LIFELINE_STATUS,
      focus: { x: 0.25, y: 0.42, w: 0.417, h: 0.091 },
      caption: 'The “Pads status” line on the status screen: the date the connected pads expire.',
      kind: 'neutral',
      models: LIFELINE_SCREENED,
      illustration: true,
    },
    {
      src: '/ref/defibtech-lifeline-pads-label.jpg',
      focus: { x: 0.4, y: 0.31, w: 0.25, h: 0.23 },
      caption: 'On the back of the pads package: the white label, with the date beside the ⌛.',
      kind: 'neutral',
      models: LIFELINES,
    },
    {
      src: '/ref/defibtech-view-pads-label.jpg',
      focus: { x: 0.68, y: 0.11, w: 0.29, h: 0.3 },
      caption: 'Or on the back of the pads package: the white label, with the date beside the ⌛.',
      kind: 'neutral',
      models: LIFELINE_SCREENED,
    },
  ],

  battery_expiry: [
    {
      src: FRX_BACK,
      focus: { x: 0.1556, y: 0.3529, w: 0.1088, h: 0.2794 },
      caption: 'The label on the battery: use the “Install before” date.',
      kind: 'neutral',
      models: ['Philips FRx'],
    },
    {
      src: HS1_BACK,
      focus: { x: 0.1041, y: 0.3321, w: 0.1301, h: 0.3139 },
      caption: 'The label on the battery: use the install-before date, not the factory date.',
      kind: 'neutral',
      models: ['Philips HS1'],
    },
    // Per ZOLL's battery-label instructions: the replacement date is
    // written on a label stuck directly below the Status Indicator.
    {
      src: '/ref/zoll-aed-plus-battery-label.svg',
      focus: { x: 0.0867, y: 0.4267, w: 0.41, h: 0.1667 },
      caption: 'The “Replace batteries on or before” label, stuck just below the status window.',
      kind: 'neutral',
      models: ['Zoll AED Plus'],
      illustration: true,
    },
    {
      src: '/ref/zoll-aed3-battery-label.jpg',
      focus: { x: 0.22, y: 0.56, w: 0.3, h: 0.18 },
      caption: 'The battery’s white label: the date after “(15)”, above INSTALL BY.',
      kind: 'neutral',
      models: ['Zoll AED 3'],
    },
    // The label faces into the unit once the battery is fitted, so these
    // show it lifted out — as the instruction asks.
    {
      src: '/ref/powerheart-g3-battery-label.jpg',
      focus: { x: 0.27, y: 0.48, w: 0.26, h: 0.11 },
      caption: 'The battery, lifted out: the date beside the factory symbol is when it was made.',
      kind: 'neutral',
      models: ['Zoll Powerheart G3'],
    },
    {
      src: '/ref/powerheart-g5-battery-label.jpg',
      focus: { x: 0.21, y: 0.42, w: 0.26, h: 0.15 },
      caption: 'The battery, lifted out: the date beside the factory symbol is when it was made.',
      kind: 'neutral',
      models: ['Zoll Powerheart G5'],
    },
    {
      src: LIFELINE_STATUS,
      focus: { x: 0.25, y: 0.361, w: 0.417, h: 0.052 },
      caption: 'The “Battery status” line on the status screen: the date the fitted battery expires.',
      kind: 'neutral',
      models: LIFELINE_SCREENED,
      illustration: true,
    },
    {
      src: '/ref/defibtech-lifeline-battery-label.jpg',
      focus: { x: 0.58, y: 0.3, w: 0.3, h: 0.14 },
      caption: 'The date is printed in the white box beside the ⌛ (blank on this display pack), not the “SN” number below it.',
      kind: 'neutral',
      models: LIFELINES,
    },
    {
      src: '/ref/defibtech-view-battery-label.jpg',
      focus: { x: 0.535, y: 0.385, w: 0.28, h: 0.1 },
      caption: 'Or on the battery itself: the date beside the ⌛, not the “SN” number.',
      kind: 'neutral',
      models: LIFELINE_SCREENED,
    },
  ],

  battery_attached: [
    {
      src: FRX_BACK,
      focus: { x: 0.1364, y: 0.1507, w: 0.259, h: 0.7169 },
      caption: 'Battery pushed fully into the back, flush with the case.',
      kind: 'good',
      models: ['Philips FRx'],
    },
    {
      src: HS1_BACK,
      focus: { x: 0.0877, y: 0.1277, w: 0.2959, h: 0.7646 },
      caption: 'Battery pushed fully into the back, flush with the case.',
      kind: 'good',
      models: ['Philips HS1'],
    },
    {
      src: '/ref/zoll-aed-plus-battery-fitted.jpg',
      focus: { x: 0.0345, y: 0.0879, w: 0.931, h: 0.7908 },
      caption: 'All ten cells seated in the battery well.',
      kind: 'good',
      models: ['Zoll AED Plus'],
    },
    {
      src: '/ref/zoll-aed-plus-battery-missing.jpg',
      focus: { x: 0.0879, y: 0.3191, w: 0.8339, h: 0.434 },
      caption: 'Battery well empty. This needs fixing.',
      kind: 'bad',
      models: ['Zoll AED Plus'],
    },
    {
      src: AED3_BACK,
      focus: { x: 0.19, y: 0.18, w: 0.61, h: 0.5 },
      caption: 'Battery clicked into the back, flush with the case.',
      kind: 'good',
      models: ['Zoll AED 3'],
    },
    {
      src: '/ref/zoll-aed3-battery-missing.jpg',
      focus: { x: 0.35, y: 0.39, w: 0.35, h: 0.3 },
      caption: 'Battery well empty, no battery fitted. This needs fixing.',
      kind: 'bad',
      models: ['Zoll AED 3'],
      illustration: true,
    },
    // No photo of a fitted G3 battery was found: a generated picture, drawn
    // from real photos of the unit and its battery, and labelled as such.
    {
      src: '/ref/powerheart-g3-battery-fitted.jpg',
      focus: { x: 0.29, y: 0.53, w: 0.58, h: 0.22 },
      caption: 'Battery pushed fully into its slot at the bottom end, flush with the case.',
      kind: 'neutral', // shows as "Illustration", not as a photo of a real unit
      models: ['Zoll Powerheart G3'],
      illustration: true,
    },
    {
      src: '/ref/powerheart-g3-battery-missing.jpg',
      focus: { x: 0.29, y: 0.44, w: 0.52, h: 0.3 },
      caption: 'The slot at the bottom end is empty, no battery fitted. This needs fixing.',
      kind: 'bad',
      models: ['Zoll Powerheart G3'],
      illustration: true,
    },
    {
      src: G5_BACK,
      focus: { x: 0.27, y: 0.22, w: 0.45, h: 0.78 },
      caption: 'Battery pressed into the back until it clicks, flush with the case.',
      kind: 'good',
      models: ['Zoll Powerheart G5'],
    },
    {
      src: '/ref/powerheart-g5-battery-out.jpg',
      focus: { x: 0.29, y: 0.03, w: 0.38, h: 0.95 },
      caption: 'Battery lifted out of its slot, not clicked in. This needs fixing.',
      kind: 'bad',
      models: ['Zoll Powerheart G5'],
    },
    {
      src: '/ref/defibtech-lifeline-battery-fitted.jpg',
      focus: { x: 0.33, y: 0.47, w: 0.21, h: 0.14 },
      caption: 'The battery pushed fully into the side, flush with the case, beside the orange eject button. Lifeline shown.',
      kind: 'good',
      models: LIFELINES,
      illustration: true,
    },
    {
      src: '/ref/defibtech-lifeline-battery-missing.jpg',
      focus: { x: 0.333, y: 0.5, w: 0.2, h: 0.14 },
      caption: 'The battery opening in the side is empty, no battery fitted. This needs fixing. Lifeline shown.',
      kind: 'bad',
      models: LIFELINES,
    },
    {
      src: VIEW_BACK,
      focus: { x: 0.29, y: 0.25, w: 0.4, h: 0.085 },
      caption: 'The battery at the top of the back, pushed in flush with the case. VIEW shown.',
      kind: 'good',
      models: LIFELINE_SCREENED,
    },
    {
      src: '/ref/defibtech-view-battery-missing.jpg',
      focus: { x: 0.33, y: 0.36, w: 0.33, h: 0.2 },
      caption: 'The battery opening on the back is empty, no battery fitted. This needs fixing. VIEW shown.',
      kind: 'bad',
      models: LIFELINE_SCREENED,
      illustration: true,
    },
  ],

  pads_connected: [
    {
      src: FRX_PADS,
      focus: { x: 0.487, y: 0.8494, w: 0.1722, h: 0.1333 },
      caption: 'This blue plug must be pushed firmly into the AED’s pads socket.',
      kind: 'neutral',
      models: ['Philips FRx'],
    },
    {
      src: HS1_FRONT,
      focus: { x: 0.274, y: 0.0312, w: 0.4989, h: 0.8693 },
      caption: 'Pads cartridge clicked flat into the front of the unit.',
      kind: 'good',
      models: ['Philips HS1'],
    },
    {
      src: ZOLL_FRONT,
      focus: { x: 0.5205, y: 0.4182, w: 0.0545, h: 0.1697 },
      caption: 'Pads cable plugged into its socket.',
      kind: 'good',
      models: ['Zoll AED Plus'],
    },
    {
      src: '/ref/zoll-aed-plus-pads-unplugged.jpg',
      focus: { x: 0.2739, y: 0.5177, w: 0.0665, h: 0.1383 },
      caption: 'Socket empty, pads not plugged in. This needs fixing.',
      kind: 'bad',
      models: ['Zoll AED Plus'],
    },
    {
      src: AED3_FRONT,
      focus: { x: 0.64, y: 0.12, w: 0.06, h: 0.28 },
      caption: 'Pads cable plugged into its socket at the top right.',
      kind: 'good',
      models: ['Zoll AED 3'],
    },
    {
      src: '/ref/zoll-aed3-pads-unplugged.jpg',
      focus: { x: 0.53, y: 0.16, w: 0.075, h: 0.15 },
      caption: 'Socket empty, the pads cable lying loose. This needs fixing.',
      kind: 'bad',
      models: ['Zoll AED 3'],
      illustration: true,
    },
    {
      src: '/ref/powerheart-g3-lid-open.jpg',
      focus: { x: 0.665, y: 0.54, w: 0.09, h: 0.13 },
      caption: 'Lid open: the pads cable’s plug pushed fully into its socket.',
      kind: 'neutral', // shows as "Illustration", not as a photo of a real unit
      models: ['Zoll Powerheart G3'],
      illustration: true,
    },
    {
      src: '/ref/powerheart-g3-pads-unplugged.jpg',
      focus: { x: 0.455, y: 0.545, w: 0.175, h: 0.105 },
      caption: 'Socket empty, the plug lying loose beside it. This needs fixing.',
      kind: 'bad',
      models: ['Zoll Powerheart G3'],
      illustration: true,
    },
    {
      src: '/ref/powerheart-g5-lid-open.jpg',
      focus: { x: 0.3, y: 0.61, w: 0.12, h: 0.13 },
      caption: 'Lid open: the pads cable’s grey connector plugged into its socket.',
      kind: 'good',
      models: ['Zoll Powerheart G5'],
    },
    {
      src: '/ref/powerheart-g5-pads-unplugged.jpg',
      focus: { x: 0.32, y: 0.46, w: 0.155, h: 0.145 },
      caption: 'Socket empty, the connector lying loose. This needs fixing.',
      kind: 'bad',
      models: ['Zoll Powerheart G5'],
      illustration: true,
    },
    {
      src: LIFELINE_FRONT,
      focus: { x: 0.279, y: 0.036, w: 0.058, h: 0.089 },
      caption: 'The pads socket at the top-left corner, by the handle: the connector pushed fully in.',
      kind: 'neutral',
      models: ['Defibtech Lifeline'],
    },
    {
      src: LIFELINE_AUTO_FRONT,
      focus: { x: 0.279, y: 0.036, w: 0.058, h: 0.089 },
      caption: 'The pads socket at the top-left corner, by the handle: the connector pushed fully in.',
      kind: 'neutral',
      models: ['Defibtech Lifeline AUTO'],
    },
    {
      src: LIFELINE_VIEW_FRONT,
      focus: { x: 0.262, y: 0.028, w: 0.058, h: 0.111 },
      caption: 'The pads socket at the top-left corner, by the handle: the connector pushed fully in.',
      kind: 'neutral',
      models: ['Defibtech Lifeline VIEW'],
    },
    {
      src: LIFELINE_ECG_FRONT,
      focus: { x: 0.288, y: 0.028, w: 0.058, h: 0.12 },
      caption: 'The pads socket at the top-left corner, by the handle: the connector pushed fully in.',
      kind: 'neutral',
      models: ['Defibtech Lifeline ECG'],
    },
    {
      src: '/ref/defibtech-lifeline-pads-unplugged.jpg',
      focus: { x: 0.3, y: 0.11, w: 0.07, h: 0.09 },
      caption: 'The pads socket at the top-left corner is empty, no connector plugged in. This needs fixing. Lifeline shown.',
      kind: 'bad',
      models: [...LIFELINES, ...LIFELINE_SCREENED],
      illustration: true,
    },
  ],

  // True of either Philips HeartStart: the small status light sits just
  // above the power button, whichever pads the unit carries.
  readiness_indicator: [
    {
      src: HS1_FRONT,
      // The Ready light itself — the small oval above the button, which the
      // ring used to take in along with the button it says not to film.
      focus: { x: 0.797, y: 0.1056, w: 0.04, h: 0.05 },
      caption: 'The small green Ready light beside the power button, not the button itself. HS1 shown.',
      kind: 'neutral',
      models: PHILIPS,
    },
    {
      src: ZOLL_FRONT,
      focus: { x: 0.5659, y: 0.7667, w: 0.0682, h: 0.0576 },
      caption: 'The status window on the handle, to the left of the power button.',
      kind: 'neutral',
      models: ['Zoll AED Plus'],
    },
    {
      src: AED3_FRONT,
      focus: { x: 0.362, y: 0.158, w: 0.07, h: 0.062 },
      caption: 'The small status window just right of the power button: a green ✓ means ready.',
      kind: 'neutral',
      models: ['Zoll AED 3'],
    },
    {
      src: G3_FRONT,
      focus: { x: 0.68, y: 0.1, w: 0.065, h: 0.11 },
      caption: 'The round Rescue Ready light beside the handle: green is ready, red needs attention.',
      kind: 'neutral',
      models: ['Zoll Powerheart G3'],
    },
    {
      src: G5_FRONT,
      focus: { x: 0.543, y: 0.19, w: 0.08, h: 0.1 },
      caption: 'The round Rescue Ready light beside the handle: green is ready, red needs attention.',
      kind: 'neutral',
      models: ['Zoll Powerheart G5'],
    },
    {
      src: LIFELINE_FRONT,
      focus: { x: 0.686, y: 0.041, w: 0.042, h: 0.056 },
      caption: 'The small status light at the top-right corner, by the handle: it flashes green when ready.',
      kind: 'neutral',
      models: ['Defibtech Lifeline'],
    },
    {
      src: LIFELINE_AUTO_FRONT,
      focus: { x: 0.686, y: 0.041, w: 0.042, h: 0.056 },
      caption: 'The small status light at the top-right corner, by the handle: it flashes green when ready.',
      kind: 'neutral',
      models: ['Defibtech Lifeline AUTO'],
    },
    {
      src: LIFELINE_VIEW_FRONT,
      focus: { x: 0.53, y: 0.237, w: 0.037, h: 0.067 },
      caption: 'The small status light just right of the power button, not the button: it flashes green when ready.',
      kind: 'neutral',
      models: ['Defibtech Lifeline VIEW'],
    },
    {
      src: LIFELINE_ECG_FRONT,
      focus: { x: 0.525, y: 0.25, w: 0.037, h: 0.067 },
      caption: 'The small status light just right of the power button, not the button: it flashes green when ready.',
      kind: 'neutral',
      models: ['Defibtech Lifeline ECG'],
    },
  ],

  // Each unit handles children differently: the FRx takes a key, the HS1 a
  // separate pads cartridge, the AED Plus a separate pack of pads, the AED 3
  // a Child button that turns its CPR Uni-padz into child pads, and the
  // Powerheart units a separate pediatric pads pack.
  child_key_pad: [
    {
      src: '/ref/philips-frx-child-key.jpg',
      caption: 'The infant/child key: a blue key with a pink ring.',
      kind: 'neutral',
      models: ['Philips FRx'],
    },
    {
      src: '/ref/philips-hs1-child-pads.svg',
      focus: { x: 0.3883, y: 0.5556, w: 0.2233, h: 0.1911 },
      caption: 'An infant/child pads cartridge: look for the teddy bear and the weight limit.',
      kind: 'neutral',
      models: ['Philips HS1'],
      illustration: true,
    },
    {
      src: '/ref/zoll-aed-plus-child-pads.svg',
      caption: 'Pedi-padz II: a separate pack of child pads, with child placement diagrams.',
      kind: 'neutral',
      models: ['Zoll AED Plus'],
      illustration: true,
    },
    {
      src: AED3_FRONT,
      focus: { x: 0.53, y: 0.62, w: 0.11, h: 0.155 },
      caption: 'The Child button: with CPR Uni-padz, it is pressed for a child under 8 or 25 kg.',
      kind: 'neutral',
      models: ['Zoll AED 3'],
    },
    {
      src: '/ref/powerheart-g3-child-pads.jpg',
      caption: 'The Child/Infant electrode pads pack (REF 9730).',
      kind: 'neutral',
      models: ['Zoll Powerheart G3'],
    },
    {
      src: '/ref/powerheart-g5-child-pads.jpg',
      caption: 'The pediatric pads pack, kept beside the AED, not plugged in.',
      kind: 'neutral',
      models: ['Zoll Powerheart G5'],
    },
    {
      src: '/ref/defibtech-lifeline-child-pads.jpg',
      caption: 'The child/infant pads pack (DDP-200P): light blue, with a blue connector.',
      kind: 'neutral',
      models: LIFELINES,
    },
    {
      src: '/ref/defibtech-view-child-pads.jpg',
      caption: 'The child/infant pads pack (DDP-2002): light blue, with a blue connector.',
      kind: 'neutral',
      models: LIFELINE_SCREENED,
    },
  ],

  aed_cabinet: [
    {
      src: '/ref/aed-cabinet.jpg',
      caption: 'Wall cabinet, door closed, clearly signed.',
      kind: 'good',
    },
  ],

  first_response_kit: [
    {
      src: '/ref/rescue-kit.jpg',
      caption: 'Rescue kit pouch, with gloves, razor, scissors and mask inside.',
      kind: 'good',
    },
  ],

  // Brand-agnostic, so an illustration rather than a photo of one site's sticker.
  emergency_contacts: [
    {
      src: '/ref/emergency-contacts.svg',
      focus: { x: 0.3742, y: 0.6056, w: 0.2533, h: 0.19 },
      caption: 'A sticker with the emergency and site contact numbers, on the AED or its cabinet.',
      kind: 'neutral',
      illustration: true,
    },
  ],
};

// This form's AED model values (the "Select your AED model(s)" options) →
// the Inspector's model names used in `models` above. Physio-Control units
// and "Other" have no verified photos, so they get none rather than a
// different brand's.
export const MODEL_NAME = {
  frx: "Philips FRx",
  hs1: "Philips HS1",
  zollPlus: "Zoll AED Plus",
  g5: "Zoll Powerheart G5",
  defibtech: "Defibtech Lifeline",
};

// This form's checklist ids (lib/inspectionChecklist.js) → the Inspector's.
const ITEM_KEY = {
  pads_expiry_date: "pads_expiry",
  battery_expiry_date: "battery_expiry",
  battery_attached: "battery_attached",
  pads_connected: "pads_connected",
  readiness_indicator: "readiness_indicator",
  serial_number: "serial_number",
  child: "child_key_pad",
  cabinet: "aed_cabinet",
  kit: "first_response_kit",
  contacts: "emergency_contacts",
};

/**
 * The reference photos for one check on one unit. Brand-agnostic photos
 * (no `models`) show for everyone; model photos only for their own model.
 * An unknown model gets only the brand-agnostic ones.
 */
export function referenceExamplesFor(item, modelValue) {
  const all = REFERENCE_EXAMPLES[ITEM_KEY[item] || item];
  if (!all) return [];
  const name = MODEL_NAME[modelValue];
  return all.filter((ex) => (ex.models ? name && ex.models.includes(name) : true));
}

/** The first "how it should look" photo for a check — the one to lead with. */
export function primaryExampleFor(item, modelValue) {
  const list = referenceExamplesFor(item, modelValue);
  return list.find((e) => e.kind !== "bad") || list[0] || null;
}

/** A "this is wrong" photo for a check, where one exists for the model. */
export function faultExampleFor(item, modelValue) {
  return referenceExamplesFor(item, modelValue).find((e) => e.kind === "bad") || null;
}

/** Warms the cache with every photo this unit's checks will show. */
export function preloadReferenceImages(modelValues) {
  if (typeof window === "undefined") return;
  const srcs = new Set();
  for (const m of modelValues) {
    for (const key of Object.keys(ITEM_KEY)) for (const ex of referenceExamplesFor(key, m)) srcs.add(ex.src);
  }
  const load = () => srcs.forEach((src) => { const img = new window.Image(); img.decoding = "async"; img.src = src; });
  if (window.requestIdleCallback) window.requestIdleCallback(load, { timeout: 3000 });
  else window.setTimeout(load, 1200);
}
