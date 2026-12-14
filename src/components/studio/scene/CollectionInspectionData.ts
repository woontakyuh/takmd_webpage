import { Box3, Vector3 } from 'three';
import type { SceneInspection } from './SceneInspection';
import type { CollectionId } from './CollectionInspectionState';
import type { Object3D } from 'three';
import { fitCollectionItem, frontPose } from './CollectionInspectionLayout';
import type { CollectionCopyPlacement } from './CollectionInspectionLayout';

export type CollectionItem = {
  readonly id: string;
  readonly collection: CollectionId;
  readonly label: string;
  readonly title: string;
  readonly date: string;
  readonly description: string;
  readonly copy: CollectionCopyPlacement;
  readonly copyAvoid?: string;
};

export const CREDENTIAL_ITEMS = [
  {
    id: 'credential-ksns', collection: 'credentials', label: 'Permanent membership',
    title: 'Korean Spinal Neurosurgery Society', date: 'March 12, 2022 · Certificate No. 580',
    description: 'The society certifies Woon Tak Yuh, M.D. as a permanent member.',
    copy: 'left',
  },
  {
    id: 'credential-snu', collection: 'credentials', label: 'Master of Science in Medicine',
    title: 'Seoul National University', date: 'February 26, 2018',
    description: 'Seoul National University conferred the degree of Master of Science in Medicine in recognition of academic achievement and the ability to conduct research.',
    copy: 'upper-right', copyAvoid: 'credential-komiss',
  },
  {
    id: 'credential-komiss', collection: 'credentials', label: 'Life membership · No. 180',
    title: 'Korean Minimally Invasive Spine Surgery Society', date: 'April 14, 2023',
    description: 'This certificate records Woon Tak Yuh’s life membership No. 180 in KOMISS.',
    copy: 'right',
  },
] as const satisfies readonly CollectionItem[];

export const AWARD_ITEMS = [
  {
    id: 'award-hallym', collection: 'awards', label: 'Appreciation plaque',
    title: 'Hallym University Dongtan Sacred Heart Hospital', date: 'January 17, 2025',
    description: 'Presented in appreciation of outstanding medical care and dedication during service in the department of neurosurgery, and contributions to its development.',
    copy: 'left',
  },
  {
    id: 'award-snuh', collection: 'awards', label: 'Neurosurgery merit award',
    title: 'Seoul National University Hospital', date: 'February 28, 2023',
    description: 'A merit award presented by the Department of Neurosurgery at Seoul National University Hospital.',
    copy: 'bottom',
  },
  {
    id: 'award-komiss', collection: 'awards', label: 'Lifetime membership · No. 180',
    title: 'Korean Minimally Invasive Spine Surgery Society', date: 'April 14, 2023',
    description: 'This award marks Woon Tak Yuh’s lifetime membership No. 180 in KOMISS.',
    copy: 'right',
  },
] as const satisfies readonly CollectionItem[];

export function inspectionFront(group: Object3D) {
  let face: Object3D | undefined;
  group.traverse(child => { if (child.userData.inspectionFront) face = child; });
  return face ? face.getWorldDirection(new Vector3()) : group.getWorldDirection(new Vector3()).negate();
}

export function collectionInspection(collection: CollectionId, width: number, height: number, members: readonly Object3D[]): SceneInspection {
  const bounds = new Box3(), front = new Vector3();
  for (const member of members) {
    member.updateWorldMatrix(true, true);
    bounds.expandByObject(member, true);
    front.add(inspectionFront(member));
  }
  const pose = frontPose(bounds, front.normalize(), { width, height }, width * .84, Math.max(48, height - 144));
  return { id: `collection-${collection}`, collection: true, ...pose };
}

export function itemInspection(item: CollectionItem, width: number, height: number, bounds: Box3,
  front: Vector3, copyHeight = 240, obstacle?: Box3): SceneInspection {
  const { position, target, offsetY } = fitCollectionItem(bounds, item.copy, { width, height }, copyHeight, obstacle, front);
  return { id: item.id, collection: true, offsetY, position, target };
}
