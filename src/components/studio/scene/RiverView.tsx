import { BanpoDiorama } from './BanpoDiorama';
import { usePhone } from './Device';

export function RiverView({ night, sky, ambient, glassOpen }: {
  readonly night: number;
  readonly sky: readonly [string, string];
  readonly ambient: boolean;
  readonly glassOpen: boolean;
}) {
  return <BanpoDiorama phone={usePhone()} night={night} sky={sky} ambient={ambient} glassOpen={glassOpen} />;
}
