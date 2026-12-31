export const ISO_MODEL_COLOR_MODES=Object.freeze([
  ['geometry','Geometry / specification'],['temp','Operating Temp 1'],['temp2','Operating Temp 2'],['pressure','Internal Pressure'],['material','Material'],
]);
export const normalizeIsoModelColor=mode=>ISO_MODEL_COLOR_MODES.some(([id])=>id===mode)?mode:'geometry';
