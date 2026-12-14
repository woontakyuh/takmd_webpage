import { localZone, officeLight } from './localTime';
import { posterUrls, setOfficePoster } from './officeBoot';

const night = officeLight(new Date(), localZone(), 'local').sun.daylight < .35;
const urls = posterUrls(night);
const preload = document.createElement('link');
preload.rel = 'preload';
preload.as = 'image';
preload.fetchPriority = 'high';
preload.href = matchMedia('(max-width: 759px) and (orientation: portrait)').matches ? urls.mobile : urls.desktop;
document.head.append(preload);

document.addEventListener('office:poster', () => {
  const studio = document.querySelector<HTMLElement>('.studio');
  const picture = studio?.querySelector<HTMLPictureElement>('.office-poster-academic picture');
  if (!studio || !picture) return;
  studio.dataset.night = String(night);
  setOfficePoster(picture, night);
}, { once: true });
