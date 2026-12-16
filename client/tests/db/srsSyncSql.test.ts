import { expect, it } from 'vitest';
import { srsEngine } from '../../src/services/srs/srsEngine';
import { createMemoryStore, reviewCard, type SrsSyncStore } from '../../src/services/srs/srsLocalStore';
import { pullLogs, pushLogs, type RemoteLogRow, type SrsRemote } from '../../src/services/srs/srsSyncCore';
import type { CardKey, Rating } from '../../src/types/srs';
import { A, createDatabase, session } from './stub';

/** Đồng bộ bằng đúng hàm SQL của T59, để tên trường và ràng buộc hai bên không lệch nhau. */
it('hai thiết bị đồng bộ qua submit_srs_reviews thật → cùng lịch, máy chủ giữ đúng thẻ', async () => {
  const db = await createDatabase(
    ['migrations_manual/add_srs_tables.sql'],
    'create table public.user_reminders (user_id uuid primary key references auth.users (id) on delete cascade);',
  );
  const { as, rows } = session(db);
  await as('authenticated', A);

  // to_json cho đúng dạng giờ mà API của Supabase trả
  const remote: SrsRemote = {
    async submit(logs, cards) {
      const [{ r }] = await rows<{ r: { serverTime: string } }>(
        'select public.submit_srs_reviews($1::jsonb, $2::jsonb) as r',
        [JSON.stringify(logs), JSON.stringify(cards)],
      );
      return r.serverTime;
    },
    fetchLogs: (after, limit) =>
      rows<RemoteLogRow>(
        `select id, card_type, item_id, rating, review_duration_ms,
                to_json(reviewed_at) #>> '{}' as reviewed_at, to_json(created_at) #>> '{}' as created_at
         from public.srs_review_logs
         where $1::timestamptz is null or (created_at, id) > ($1::timestamptz, $2::uuid)
         order by srs_review_logs.created_at, id limit $3`,
        [after?.createdAt ?? null, after?.id ?? null, limit],
      ),
  };

  const stores = [createMemoryStore(), createMemoryStore()];
  const keys: CardKey[] = [
    { cardType: 'vocab', itemId: '5001' },
    { cardType: 'kanji', itemId: 'n3_k:12' },
    { cardType: 'grammar', itemId: 'g1' },
  ];
  const start = Date.parse('2026-09-01T01:00:00.000Z');
  for (let n = 0; n < 60; n += 1) {
    const store: SrsSyncStore = stores[(n * 7) % 5 > 2 ? 1 : 0];
    const key = keys[n % keys.length];
    const when = new Date(start + n * 31 * 3_600_000 + n);
    const card = (await store.getCard(key)) ?? srsEngine.createCard(key, ['star'], when);
    await reviewCard(store, card, (((n * 5) % 4) + 1) as Rating, when, n * 100);
  }

  for (const store of [...stores, ...stores]) {
    await pullLogs(store, remote);
    await pushLogs(store, remote, new Set());
  }

  const [first, second] = await Promise.all(stores.map((store) => store.listLogs()));
  expect(first).toHaveLength(60);
  expect(second.map((log) => log.id)).toEqual(first.map((log) => log.id));
  expect(await stores[0].unsyncedLogs()).toHaveLength(0);

  const server = await rows<{ item_id: string; reps: number; due: string; last: string }>(
    'select item_id, reps, due_at as due, last_review_at as last from public.srs_cards',
  );
  expect(server).toHaveLength(keys.length);
  for (const key of keys) {
    const card = (await stores[0].getCard(key))!;
    const { addedAt: _a, sources: _s, ...schedule } = card;
    expect(await stores[1].getCard(key)).toMatchObject(schedule);
    const row = server.find((r) => r.item_id === key.itemId)!;
    expect([row.reps, new Date(row.due).toISOString(), new Date(row.last).toISOString()]).toEqual([
      card.reps,
      card.due,
      card.lastReview,
    ]);
  }
});
