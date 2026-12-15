import { BanpoDiorama } from './BanpoDiorama';
import { usePhone } from './Device';

export function RiverView({ night, sky, ambient }: {
  readonly night: boolean;
  readonly sky: readonly [string, string];
  readonly ambient: boolean;
}) {
  return <BanpoDiorama phone={usePhone()} night={night} sky={sky} ambient={ambient} />;
}
