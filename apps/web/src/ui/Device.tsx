import type { CampaignId, Career } from '@df3d/campaign';
import { MAP_IDS, type MapId } from '@df3d/world';
import { useEffect, useState } from 'react';
import { byHand, standalone, type Installation } from '../game/installation.ts';
import { keepMaps, megabytes, missingMaps } from '../game/kept-maps.ts';
import { t } from '../i18n.ts';
import { MAP_NAMES } from './Battle.tsx';
import { CareerFile } from './CareerFile.tsx';

function FullScreen(p: { installation: Installation }) {
  const { offer } = p.installation;
  if (standalone() || (!offer && !byHand())) return null;
  return (
    <>
      <h3>{t('On the whole display')}</h3>
      {offer ? (
        <button onClick={() => void p.installation.install()}>{t('Install the game')}</button>
      ) : (
        <p>
          {t(
            'In Safari open Share, choose Add to Home Screen and start the game from there. Then nothing takes away a part of the picture.',
          )}
        </p>
      )}
    </>
  );
}

/** Which maps are on the device, and a way to get the others. */
function Offline(p: { keeps: boolean }) {
  const [missing, setMissing] = useState<readonly MapId[] | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  useEffect(() => {
    void missingMaps().then(setMissing);
  }, [p.keeps]);
  if (!p.keeps || !missing)
    return (
      <>
        <h3>{t('Without a connection')}</h3>
        <p>{t('Browsers keep the game on the device only when it comes over HTTPS.')}</p>
      </>
    );
  const fetchAll = (): void => {
    setState('busy');
    keepMaps(missing, () => void missingMaps().then(setMissing)).then(
      () => setState('idle'),
      () => setState('failed'),
    );
  };
  const here = MAP_IDS.filter((id) => !missing.includes(id));
  return (
    <>
      <h3>{t('Without a connection')}</h3>
      <p>
        {missing.length === 0
          ? t('The whole game is on this device. Only online battles need a connection.')
          : t('On this device: {maps}. Everything there works without a connection.', {
              maps: here.map((id) => t(MAP_NAMES[id])).join(', '),
            })}
      </p>
      {missing.length > 0 && (
        <button disabled={state === 'busy'} onClick={fetchAll}>
          {state === 'busy'
            ? t('Fetching {map}…', { map: t(MAP_NAMES[missing[0]!]) })
            : t('Fetch the other maps ({n} MB)', { n: megabytes(missing) })}
        </button>
      )}
      {state === 'failed' && (
        <p className="trouble" role="alert">
          {t('Check the connection and try again.')}
        </p>
      )}
    </>
  );
}

/** The game as an app: whole display, no connection, careers that travel. */
export function DevicePage(p: {
  installation: Installation;
  careers: ReadonlyMap<CampaignId, Career>;
  take(careers: readonly Career[]): void;
  back(): void;
}) {
  return (
    <section className="device">
      <h2>{t('App and offline')}</h2>
      <FullScreen installation={p.installation} />
      <Offline keeps={p.installation.keeps} />
      <CareerFile all={p.careers} take={p.take} />
      <button className="quiet" onClick={p.back}>
        {t('Back')}
      </button>
    </section>
  );
}
