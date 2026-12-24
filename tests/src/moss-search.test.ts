import { assert, test } from 'vitest';

import { runScenario } from '@holochain-open-dev/tryorama';
import { Link } from '@holochain/client';

import { appletServices } from '../../ui/src/we';

const happPath = () => process.cwd() + '/../workdir/ziptest.happ';

// ZipTest holds no text that a person wrote, so it gives Moss no search hits. This runs the
// tool's own search functions while the conductor holds records whose content has the query word.
test('Moss search gives no hits', async () => {
  await runScenario(async (scenario) => {
    const alice = await scenario.addPlayerWithApp({
      appBundleSource: { type: 'path', value: happPath() },
    });
    const dnaHash = alice.cells[0].cell_id[0];
    const call = (fn_name: string, payload: unknown): Promise<any> =>
      alice.cells[0].callZome({ zome_name: 'ziptest', fn_name, payload });

    // One thing, and a batch with a tag, through the zome call that the UI makes.
    await call('create_thing', { thing: { content: 'zebra' }, bunch: 'zebra', reps: 1, tag: undefined });
    await call('create_thing', { thing: { content: 'zebra' }, bunch: 'run', reps: 3, tag: 'zebra.1' });
    const things: Link[] = await call('get_things', 'zebra');
    assert.equal(things.length, 1, 'the conductor holds the thing');

    // Neither function reads the applet hash or calls Moss.
    const args = [alice.appWs, dnaHash, undefined as any, 'zebra'] as const;
    const hits = await appletServices.searchAssets!(...args, { limit: 10, maxMatchesPerHit: 5 });
    assert.deepEqual(hits, []);
    assert.deepEqual(await appletServices.search!(...args), []);
  });
});
