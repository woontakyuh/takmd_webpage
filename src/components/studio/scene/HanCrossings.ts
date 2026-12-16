type Crossing = {
  name: string;
  label: string;
  kind: 'arch' | 'beam' | 'cable' | 'truss' | 'under' | 'rail' | 'twin' | 'double' | 'railbeam';
  from: [number, number];
  to: [number, number];
};

export const crossings: Crossing[] = [
  { name: 'Banghwa', label: 'Banghwa Bridge', kind: 'arch', from: [-15745, 8254], to: [-13911, 9692] },
  { name: 'Magok', label: 'Magok Bridge', kind: 'beam', from: [-13773, 7326], to: [-12657, 8954] },
  { name: 'Gayang', label: 'Gayang Bridge', kind: 'beam', from: [-12010, 5804], to: [-11077, 7359] },
  { name: 'World Cup', label: 'World Cup Bridge', kind: 'cable', from: [-9690, 4344], to: [-9239, 5543] },
  { name: 'Seongsan', label: 'Seongsan Bridge', kind: 'arch', from: [-9193, 4033], to: [-8575, 5339] },
  { name: 'Yanghwa', label: 'Yanghwa Bridge', kind: 'arch', from: [-8197, 3032], to: [-7295, 4167] },
  { name: 'Dangsan', label: 'Dangsan Railway Bridge', kind: 'arch', from: [-7813, 2847], to: [-7033, 4098] },
  { name: 'Seogang', label: 'Seogang Bridge', kind: 'arch', from: [-6161, 2493], to: [-5356, 4068] },
  { name: 'Mapo', label: 'Mapo Bridge', kind: 'beam', from: [-5453, 2162], to: [-4343, 3040] },
  { name: 'Wonhyo', label: 'Wonhyo Bridge', kind: 'beam', from: [-4949, 1285], to: [-3158, 2512] },
  { name: 'Hangang Railway', label: 'Hangang Railway Bridge', kind: 'rail', from: [-3860, 670], to: [-3125, 1510] },
  { name: 'Hangang South', label: 'Hangang Bridge', kind: 'arch', from: [-3138, 422], to: [-2951, 754] },
  { name: 'Hangang North', label: 'Hangang Bridge', kind: 'arch', from: [-2871, 897], to: [-2680, 1320] },
  { name: 'Dongjak', label: 'Dongjak Bridge', kind: 'arch', from: [-1019.9, -445.3], to: [-789.4, 484.2] },
  { name: 'Hannam', label: 'Hannam Bridge', kind: 'twin', from: [2190.5, 1467.9], to: [1617.2, 2236.8] },
  { name: 'Dongho', label: 'Dongho Bridge', kind: 'truss', from: [2923, 2298.1], to: [2306.9, 3412.7] },
  { name: 'Seongsu', label: 'Seongsu Bridge', kind: 'under', from: [3745, 2452], to: [3896, 3614] },
  { name: 'Yeongdong', label: 'Yeongdong Bridge', kind: 'beam', from: [5576, 1788], to: [5963, 2651] },
  { name: 'Cheongdam', label: 'Cheongdam Bridge', kind: 'double', from: [6379, 1179], to: [6907, 3167] },
  { name: 'Jamsil', label: 'Jamsil Bridge', kind: 'beam', from: [9184, 968], to: [8516, 2077] },
  { name: 'Jamsil Railway', label: 'Jamsil Railway Bridge', kind: 'railbeam', from: [9796, 1384], to: [9133, 2684] },
  { name: 'Olympic', label: 'Olympic Bridge', kind: 'cable', from: [10331, 2134], to: [9525, 3125] },
  { name: 'Cheonho', label: 'Cheonho Bridge', kind: 'beam', from: [11250, 3423], to: [10173, 3819] },
  { name: 'Gwangjin', label: 'Gwangjin Bridge', kind: 'beam', from: [11350, 3610], to: [10331, 4013] },
  { name: 'Guri-Amsa', label: 'Guri-Amsa Bridge', kind: 'arch', from: [12693, 6099], to: [12042, 7030] },
  { name: 'Godeok-Topyeong', label: 'Godeok-Topyeong Bridge', kind: 'beam', from: [14383, 6334], to: [13120, 7508] },
  { name: 'Gangdong', label: 'Gangdong Bridge', kind: 'beam', from: [15346, 6988], to: [14726, 7932] },
];
