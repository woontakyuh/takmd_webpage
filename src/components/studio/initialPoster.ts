import { localZone, officeLight } from './localTime';
import { setOfficePoster } from './officeBoot';

const studio = document.querySelector<HTMLElement>('.studio');
const picture = studio?.querySelector<HTMLPictureElement>('.office-poster-academic picture');
if (studio && picture) {
  const night = officeLight(new Date(), localZone(), 'local').sun.daylight < .35;
  studio.dataset.night = String(night);
  setOfficePoster(picture, night);
}
