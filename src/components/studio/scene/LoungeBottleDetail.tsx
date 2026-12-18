import { useState } from 'react';
import { WHISKY_BOTTLES } from './WhiskyBottleSpecs';
import { WHISKY_BOTTLE_INFO } from './WhiskyBottleInfo';
import { bottlePath } from './loungeFinish';
import { useIdleDetail } from './motionIdle';

export default function LoungeBottleDetail({ index, back }: { index: number; back: () => void }) {
  const [decoded, setDecoded] = useState(false);
  const ready = useIdleDetail(true);
  const info = WHISKY_BOTTLE_INFO[WHISKY_BOTTLES[index].image];
  return (
    <article aria-live="polite">
      <div className="bar-photo">
        <img src={bottlePath(index, true)} alt="" />
        {ready && (
          <img
            src={bottlePath(index, false)}
            alt={info.brand}
            onLoad={() => setDecoded(true)}
            style={{ opacity: decoded ? 1 : 0 }}
          />
        )}
      </div>
      <div>
        <small>
          {info.origin} · {info.strength} · {info.volume}
        </small>
        <h2>{info.brand}</h2>
        <strong>{info.expression}</strong>
        <p>{info.character}</p>
        <button onClick={back}>Return bottle</button>
      </div>
    </article>
  );
}
