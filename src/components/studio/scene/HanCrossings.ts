type Crossing = {
  name: string;
  label: string;
  kind: 'arch' | 'beam' | 'cable' | 'truss' | 'under' | 'rail' | 'twin' | 'double' | 'railbeam';
  from: [number, number];
  to: [number, number];
};

export const crossings: Crossing[] = [
  { name: 'Banghwa', label: '방화대교', kind: 'arch', from: [-15745, 8254], to: [-13911, 9692] },
  { name: 'Magok', label: '마곡대교', kind: 'beam', from: [-13773, 7326], to: [-12657, 8954] },
  { name: 'Gayang', label: '가양대교', kind: 'beam', from: [-12010, 5804], to: [-11077, 7359] },
  { name: 'World Cup', label: '월드컵대교', kind: 'cable', from: [-9690, 4344], to: [-9239, 5543] },
  { name: 'Seongsan', label: '성산대교', kind: 'arch', from: [-9193, 4033], to: [-8575, 5339] },
  { name: 'Yanghwa', label: '양화대교', kind: 'arch', from: [-8197, 3032], to: [-7295, 4167] },
  { name: 'Dangsan', label: '당산철교', kind: 'arch', from: [-7813, 2847], to: [-7033, 4098] },
  { name: 'Seogang', label: '서강대교', kind: 'arch', from: [-6161, 2493], to: [-5356, 4068] },
  { name: 'Mapo', label: '마포대교', kind: 'beam', from: [-5453, 2162], to: [-4343, 3040] },
  { name: 'Wonhyo', label: '원효대교', kind: 'beam', from: [-4949, 1285], to: [-3158, 2512] },
  { name: 'Hangang Railway', label: '한강철교', kind: 'rail', from: [-3860, 670], to: [-3125, 1510] },
  { name: 'Hangang South', label: '한강대교', kind: 'arch', from: [-3138, 422], to: [-2951, 754] },
  { name: 'Hangang North', label: '한강대교', kind: 'arch', from: [-2871, 897], to: [-2680, 1320] },
  { name: 'Dongjak', label: '동작대교', kind: 'arch', from: [-1019.9, -445.3], to: [-789.4, 484.2] },
  { name: 'Hannam', label: '한남대교', kind: 'twin', from: [2190.5, 1467.9], to: [1617.2, 2236.8] },
  { name: 'Dongho', label: '동호대교', kind: 'truss', from: [2923, 2298.1], to: [2306.9, 3412.7] },
  { name: 'Seongsu', label: '성수대교', kind: 'under', from: [3745, 2452], to: [3896, 3614] },
  { name: 'Yeongdong', label: '영동대교', kind: 'beam', from: [5576, 1788], to: [5963, 2651] },
  { name: 'Cheongdam', label: '청담대교', kind: 'double', from: [6379, 1179], to: [6907, 3167] },
  { name: 'Jamsil', label: '잠실대교', kind: 'beam', from: [9184, 968], to: [8516, 2077] },
  { name: 'Jamsil Railway', label: '잠실철교', kind: 'railbeam', from: [9796, 1384], to: [9133, 2684] },
  { name: 'Olympic', label: '올림픽대교', kind: 'cable', from: [10331, 2134], to: [9525, 3125] },
  { name: 'Cheonho', label: '천호대교', kind: 'beam', from: [11250, 3423], to: [10173, 3819] },
  { name: 'Gwangjin', label: '광진교', kind: 'beam', from: [11350, 3610], to: [10331, 4013] },
  { name: 'Guri-Amsa', label: '구리암사대교', kind: 'arch', from: [12693, 6099], to: [12042, 7030] },
  { name: 'Godeok-Topyeong', label: '고덕토평대교', kind: 'beam', from: [14383, 6334], to: [13120, 7508] },
  { name: 'Gangdong', label: '강동대교', kind: 'beam', from: [15346, 6988], to: [14726, 7932] },
];
