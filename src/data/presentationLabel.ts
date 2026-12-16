// Preserve the upstream identifiers used to classify and sync talks.
const english = new Map([
  ['해외학회', 'International conference'], ['제약', 'Pharmaceuticals'], ['내시경학회', 'Endoscopy society'],
  ['동탄 나래울 사회복지관', 'Dongtan Naraeul Welfare Center'], ['경기남부', 'Southern Gyeonggi'],
  ['성인척추변형심포지엄', 'Adult Spinal Deformity Symposium'], ['대한노인신경외과학회', 'Korean Society of Geriatric Neurosurgery'],
  ['초당제약', 'Chodang Pharm'], ['전남대 CDW 구축 심포지엄', 'Chonnam National University CDW Symposium'],
  ['부울경', 'Busan, Ulsan and Gyeongnam'], ['기초연구회', 'KNS Basic Research'], ['윌스기념병원', 'Wiltse Memorial Hospital'],
  ['대신디융', 'KNS Digital Convergence'], ['직원교육', 'Staff training'], ['나누리', 'Nanoori'],
  ['대한신경손상학회', 'Korean Neurotraumatology Society'], ['대한통증연구회', 'Korean Pain Research Society'],
]);

export const presentationLabel = (value: string) => english.get(value) ?? value;

