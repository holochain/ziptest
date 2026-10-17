import { assert, test } from 'vitest';

import { dhtSync, runScenario } from '@holochain-open-dev/tryorama';
import { ActionHash, Link, Record, Signal, SignalType } from '@holochain/client';
import { decode } from '@msgpack/msgpack';

const happPath = () => process.cwd() + '/../workdir/ziptest.happ';
const appSource = () => ({
  appBundleSource: { type: 'path' as const, value: happPath() },
});

const decodeEntry = (record: Record): any => decode((record.entry as any).Present.entry);

// Two agents, calls into ziptest's own coordinator zome.
// 1. Alice writes a Thing, Bob reads it back after dhtSync.
// 2. Alice sends Bob a remote signal. Bob's conductor only runs the
//    `recv_remote_signal` call if the unrestricted cap grant that `init` creates
//    (CapGrantEntry::new_zome_call_grant, the Holochain 0.7.1 shape) exists, so
//    receiving the signal proves Bob's init committed that grant.
test('thing round-trip and remote signal across two agents', async () => {
  await runScenario(async (scenario) => {
    const [alice, bob] = await scenario.addPlayersWithApps([appSource(), appSource()]);
    await scenario.shareAllAgents();
    const dnaHash = alice.cells[0].cell_id[0];

    // Bob's first zome call runs his init (and creates his cap grant).
    const before: Link[] = await bob.cells[0].callZome({
      zome_name: 'ziptest',
      fn_name: 'get_things',
      payload: 'bunch-1',
    });
    assert.equal(before.length, 0);

    const created: Record[] = await alice.cells[0].callZome({
      zome_name: 'ziptest',
      fn_name: 'create_thing',
      payload: { thing: { content: 'hello from alice' }, bunch: 'bunch-1', reps: null, tag: null },
    });
    assert.equal(created.length, 1);
    const thingHash: ActionHash = created[0].signed_action.hashed.hash;

    await dhtSync([alice, bob], dnaHash);

    const links: Link[] = await bob.cells[0].callZome({
      zome_name: 'ziptest',
      fn_name: 'get_things',
      payload: 'bunch-1',
    });
    assert.equal(links.length, 1);
    assert.deepEqual(links[0].target, thingHash);

    const read: Record | undefined = await bob.cells[0].callZome({
      zome_name: 'ziptest',
      fn_name: 'get_thing',
      payload: thingHash,
    });
    assert.ok(read);
    assert.deepEqual(decodeEntry(read!), { content: 'hello from alice' });
    assert.deepEqual(read!.signed_action.hashed.content.header.author, alice.agentPubKey);

    // Remote signal Alice -> Bob.
    const received = new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('no remote signal within 30 s')), 30_000);
      bob.appWs.on('signal', (signal: Signal) => {
        if (signal.type !== SignalType.App) return;
        const payload: any = signal.value.payload;
        if (payload?.type === 'Message') {
          clearTimeout(timer);
          resolve(payload);
        }
      });
    });
    await alice.cells[0].callZome({
      zome_name: 'ziptest',
      fn_name: 'send_message',
      payload: { streamId: 'stream-1', content: 'ping', agents: [bob.agentPubKey] },
    });
    const message = await received;
    assert.equal(message.stream_id, 'stream-1');
    assert.equal(message.content, 'ping');
    assert.deepEqual(new Uint8Array(message.from), alice.agentPubKey);
  });
});
