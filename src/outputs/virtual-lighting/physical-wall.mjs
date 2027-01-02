// The supplied, ordered device-state export is the canonical physical map.
// It already uses normalized top-down coordinates. Do not reorient or re-index.
import wallMapping from './twinkly-wall-mapping.json' with {type:'json'};

export const wallCoordinates = Object.freeze(wallMapping.mapping.points.map(Object.freeze));
export const wallDimensions = Object.freeze({width:1.48,height:1.13,dimensionUnit:'m',verticalSpacing:0.10});
