// filename: js/data/rates.js
// Labor, production, material, finish and markup defaults for a misc-metals shop
// building steel stairs. Every number is a starting point — tune them in
// Libraries › Labor & rates; the tuned set is saved and reused on every bid.
// Hours are man-hours.

export function defaultRates() {
  return {
    labor: { shopRate: 85, fieldRate: 95, draftRate: 75, crewSize: 3 },
    material: {
      perLb: 1.15,            // structural shapes, carbon steel
      // Optional $/lb by family the way supplier counter sheets price them.
      // Blank (null) = use perLb for everything.
      perLbByFamily: { tube: null, structural: null },
      platePerLb: 1.05,
      sheetPerLb: 1.1,        // pan sheet (formed in the shop)
      floorPlatePerLb: 1.3,   // diamond floor plate
      concretePerCY: 260,     // only when concrete fill is by us
      wastePct: 8,
      buyFullSticks: true,
    },
    production: {
      // ---- shop ----
      fabPerStringer: 2.5,        // layout, cut ends, cope, mark, punch
      fabPerStringerEnd: 0.35,    // clip / shoe / end plate per stringer end
      fabPerTread: { pan: 0.75, grating: 0.2, checker: 0.7, plate: 0.6, none: 0 }, // per tread incl. carriers / welding
      fabPerRiser: 0.25,          // separate riser plate (checker / plate treads with closed risers)
      fabPerLanding: 3.5,         // frame layout & assembly
      fabLandingPerSqft: { pan: 0.08, grating: 0.03, checker: 0.07 },
      fabPerLandingPost: 1.0,
      fabMonoArm: 0.5,            // monostringer tread arm
      fabGuardPerLF: { picket: 0.55, horizontal: 0.45, cable: 0.35, mesh: 0.45, rails: 0.3 },
      stairFactor: 1.4,           // raked guard multiplier
      fabPerRailPost: 0.35,
      fabHandrailPerLF: 0.22,
      fabPerBracket: 0.1,
      fabPerExtension: 0.35,      // handrail return / extension
      // ---- field ----
      installPerFlight: 8,        // set and connect stringers & assembled flight
      installPerLanding: 6,
      installPerTread: { pan: 0, grating: 0.25, checker: 0.1, plate: 0.15, none: 0 },
      installPerLandingPost: 1,
      installPerAnchor: 0.2,      // drill & set
      installGuardPerLF: 0.35,
      installHandrailPerLF: 0.2,
      installPerBracket: 0.2,
      hoistPerStory: 2,           // extra handling per story above the first
      // ---- office ----
      draftingBase: 4,
      draftingPerFlight: 3,
      draftingPerLanding: 2,
      draftingRailPerLF: 0.02,
      fieldMeasure: 3,
    },
    // finish $ = max(minCharge, weight x weightFactor x perLb + area x perSqft)
    finish: {
      none:    { name: 'Mill / bare',                  perLb: 0,    perSqft: 0,    minCharge: 0,   weightFactor: 1 },
      primer:  { name: 'Shop primer',                  perLb: 0,    perSqft: 0.65, minCharge: 0,   weightFactor: 1 },
      powder:  { name: 'Powder coat',                  perLb: 0,    perSqft: 3.25, minCharge: 250, weightFactor: 1 },
      galv:    { name: 'Hot-dip galvanize',            perLb: 0.55, perSqft: 0,    minCharge: 350, weightFactor: 1.06 },
      duplex:  { name: 'Galvanize + paint (duplex)',   perLb: 0.55, perSqft: 1.85, minCharge: 500, weightFactor: 1.06 },
    },
    other: { shopConsumablesPerHr: 6, delivery: 350, mobilizationPerTrip: 150, trips: 2, equipmentPerDay: 0, permitAllowance: 0, engineeringAllowance: 0 },
    markup: { materialPct: 15, overheadPct: 20, contingencyPct: 5, profitPct: 12, taxOnMaterialPct: 0 },
    clarifications: [
      'Price based on the floor-to-floor heights and dimensions shown; field verify before fabrication.',
      'Concrete fill in pans and landings by others unless listed above.',
      'Excludes delegated design / stamped calculations, permits and inspections unless listed above.',
      'Supporting structure, embeds in concrete, and blocking by others; adequate for stair reactions.',
      'Excludes touch-up painting after erection, fireproofing and finish painting unless listed above.',
      'Price valid for 30 days.',
    ].join('\n'),
  };
}

// Code bases for the screening checks. Values from the 2021 IBC / IRC and OSHA
// 29 CFR 1910 Subpart D. Always confirm with the AHJ and the engineer of record.
export const CODE_BASES = {
  IBC2021: {
    name: 'IBC 2021 (commercial / multifamily egress)', short: 'IBC',
    riserMax: 7, riserMin: 4, treadMin: 11, nosingMin: 0, nosingMax: 1.25,
    widthMin: 44, widthMinSmall: 36, headroom: 80, flightRiseMax: 144,
    landingDepthStraightCap: 48, landingDepthMin: 0, landingDepthToWidth: true,
    hrMin: 34, hrMax: 38, hrRule: 'both', hrExtensions: true,
    guardHeight: 42, stairGuardHeight: 42, guardTrigger: 30,
    sphere: 4, sphereUpper: 4.375, triangle: 6, openRiserSphere: 4, industrialSphere: 21,
    angleMin: 0, angleMax: 90,
    liveLoadPsf: 100, concLb: 300,
    hrGripMin: 1.25, hrGripMax: 2.0, hrWallClear: 1.5,
  },
  IRC2021: {
    name: 'IRC 2021 (one- & two-family)', short: 'IRC',
    riserMax: 7.75, riserMin: 0, treadMin: 10, nosingMin: 0.75, nosingMax: 1.25,
    widthMin: 36, widthMinSmall: 36, headroom: 80, flightRiseMax: 151,
    landingDepthStraightCap: 0, landingDepthMin: 36, landingDepthToWidth: false,
    hrMin: 34, hrMax: 38, hrRule: 'one', hrExtensions: false,
    guardHeight: 36, stairGuardHeight: 34, guardTrigger: 30,
    sphere: 4, sphereUpper: 4, stairSphere: 4.375, triangle: 6, openRiserSphere: 4, industrialSphere: 4,
    angleMin: 0, angleMax: 90,
    liveLoadPsf: 40, concLb: 300,
    hrGripMin: 1.25, hrGripMax: 2.0, hrWallClear: 1.5,
  },
  OSHA: {
    name: 'OSHA 1910 Subpart D (industrial stairs)', short: 'OSHA',
    riserMax: 7.5, riserMin: 6, treadMin: 9.5, nosingMin: 0, nosingMax: 99,
    widthMin: 22, widthMinSmall: 22, headroom: 80, flightRiseMax: 0,
    landingDepthStraightCap: 0, landingDepthMin: 30, landingDepthToWidth: false,
    hrMin: 30, hrMax: 38, hrRule: 'osha', hrExtensions: false,
    guardHeight: 42, stairGuardHeight: 42, guardTrigger: 48,
    sphere: 19, sphereUpper: 19, triangle: 19, openRiserSphere: 0, industrialSphere: 19,
    angleMin: 30, angleMax: 50,
    liveLoadPsf: 100, concLb: 1000,
    hrGripMin: 1.25, hrGripMax: 2.0, hrWallClear: 2.25,
  },
  CUSTOM: {
    name: 'Custom / local amendments', short: 'Custom',
    riserMax: 7, riserMin: 4, treadMin: 11, nosingMin: 0, nosingMax: 1.25,
    widthMin: 44, widthMinSmall: 36, headroom: 80, flightRiseMax: 144,
    landingDepthStraightCap: 48, landingDepthMin: 0, landingDepthToWidth: true,
    hrMin: 34, hrMax: 38, hrRule: 'both', hrExtensions: true,
    guardHeight: 42, stairGuardHeight: 42, guardTrigger: 30,
    sphere: 4, sphereUpper: 4.375, triangle: 6, openRiserSphere: 4, industrialSphere: 21,
    angleMin: 0, angleMax: 90,
    liveLoadPsf: 100, concLb: 300,
    hrGripMin: 1.25, hrGripMax: 2.0, hrWallClear: 1.5,
  },
};
