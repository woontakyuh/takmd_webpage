// Printed skins can sit only 0.02–0.25 mm from the backing. At 4 m a
// 24-bit depth step is already ~0.064 mm. Bias only the ink toward the eye,
// without a slope term that could pull grazing-angle prints through frames.
export const printDepth = { polygonOffset: true, polygonOffsetUnits: -4 } as const;
