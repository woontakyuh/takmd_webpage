import { profile } from '../../data/bjj-public.json';
import { appointment } from '../../data/appointment';

export const PERSONAL_LINKS = {
  email: 'mailto:woontak.yuh@gmail.com',
  hospital: 'https://chamhosp.co.kr/?p=10_view&doctorId=125&dType=department',
  instagram: 'https://www.instagram.com/tak_md/',
  youtube: 'https://www.youtube.com/@tak_md/shorts',
  linkedin: 'https://www.linkedin.com/in/woon-tak-yuh-03420311b/',
  workshop: '/education',
  awardShort: 'https://www.youtube.com/shorts/UyUNSzS4AXs',
} as const;

export const workplace = {
  label: 'Workplace',
  title: appointment.hospital,
  description: `${appointment.role}, ${appointment.center} · ${appointment.year}. Affiliated with ${appointment.affiliate}.`,
  action: 'Hospital website',
  href: PERSONAL_LINKS.hospital,
} as const;

export const SURFBOARD_STORY = {
  title: 'Bing Beacon',
  edition: '60th Anniversary · 9′6″',
  dateTime: '2019-09-30',
  dateLabel: '30 September 2019',
  place: 'Encinitas, California',
  description: 'Picked up at the Bing factory on 30 September 2019. A 9′6″ Beacon, made for Bing’s 60th anniversary.',
  caption: 'Picking up my Beacon at the Bing factory.',
  photo: '/images/surfing/bing-factory-2019.webp',
  photoAlt: 'A handshake beside the amber Bing Beacon surfboard during pickup at the Bing factory in Encinitas.',
  photoWidth: 900,
  photoHeight: 1200,
} as const;

const stripe = ['no stripes', 'first stripe', 'second stripe', 'third stripe', 'fourth stripe'][profile.stripes];

export const personalInterests = {
  bjj: {
    title: 'Jiu-jitsu.',
    eyebrow: 'Outside the office / On the mat',
    introduction: 'Brazilian jiu-jitsu is part of Woon Tak Yuh’s life outside clinical practice.',
    object: 'The gi & the belt',
    description: `I train in a white Control gi. My current rank is ${profile.belt} belt · ${stripe}. Training is another part of life beyond the hospital.`,
    route: '/jiu-jitsu',
    action: 'About jiu-jitsu',
    emailSubject: 'Jiu-jitsu — hello from your office',
  },
  surfing: {
    title: 'Surfing.',
    eyebrow: 'Outside the office / By the sea',
    introduction: SURFBOARD_STORY.description,
    object: `${SURFBOARD_STORY.title} · ${SURFBOARD_STORY.edition}`,
    description: SURFBOARD_STORY.caption,
    route: '/surfing',
    action: 'About surfing',
    emailSubject: 'Surfing — hello from your office',
  },
} as const;

export type PersonalInterest = keyof typeof personalInterests;
