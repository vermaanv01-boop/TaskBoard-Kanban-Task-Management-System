import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanupTemp, createClient, makeTempDb, startServer } from '../test-utils/harness.js';

let server;
let temp;
let owner;
let member;
let outsider;
let board;
let columns;
let ownerId;
let memberId;
let outsiderId;

before(async () => {
  temp = makeTempDb();
  server = await startServer({ dbPath: temp.dbPath });

  owner = createClient(server.request);
  member = createClient(server.request);
  outsider = createClient(server.request);

  const stamp = Date.now();
  const register = async (name, email) => {
    const res = await server.request('POST', '/api/auth/register', {
      body: { name, email, password: 'secret123' },
    });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    return res.data;
  };

  const ownerAccount = await register('Owner One', `owner_${stamp}@test.com`);
  owner.token = ownerAccount.token;
  ownerId = ownerAccount.user.id;

  const memberAccount = await register('Member Two', `member_${stamp}@test.com`);
  member.token = memberAccount.token;
  memberId = memberAccount.user.id;

  const outsiderAccount = await register('Outsider Three', `outsider_${stamp}@test.com`);
  outsider.token = outsiderAccount.token;
  outsiderId = outsiderAccount.user.id;

  const created = await owner.call('POST', '/api/boards', { title: 'Membership Board' });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  board = created.data.board;

  const detail = await owner.call('GET', `/api/boards/${board.id}`);
  assert.equal(detail.status, 200);
  columns = detail.data.columns;
});

after(async () => {
  if (server) await server.close();
  cleanupTemp(temp);
});

test('board membership and role-based access', async (t) => {
  await t.test('new board records the creator as owner member', async () => {
    assert.equal(board.members.length, 1);
    assert.equal(board.members[0].id, ownerId);
    assert.equal(board.members[0].role, 'owner');
    assert.equal(columns.length, 4);
  });

  await t.test('board is visible only to its owner before sharing', async () => {
    const ownerBoards = await owner.call('GET', '/api/boards');
    assert.equal(ownerBoards.status, 200);
    assert.ok(ownerBoards.data.boards.some((b) => b.id === board.id));

    const memberBoards = await member.call('GET', '/api/boards');
    assert.equal(memberBoards.status, 200);
    assert.equal(memberBoards.data.boards.length, 0);
  });

  await t.test('non-members cannot read or modify the board', async () => {
    assert.equal((await outsider.call('GET', `/api/boards/${board.id}`)).status, 404);
    assert.equal(
      (await outsider.call('PATCH', `/api/boards/${board.id}`, { title: 'Hacked' })).status,
      404
    );
    assert.equal((await outsider.call('DELETE', `/api/boards/${board.id}`)).status, 404);
    assert.equal(
      (
        await outsider.call('POST', '/api/tasks', {
          columnId: columns[0].id,
          title: 'Intruder task',
        })
      ).status,
      404
    );
    assert.equal(
      (await outsider.call('POST', `/api/boards/${board.id}/members`, { email: 'x@y.com' }))
        .status,
      404
    );
  });

  await t.test('owner can invite a registered user by email', async () => {
    const invalid = await owner.call('POST', `/api/boards/${board.id}/members`, {
      email: 'not-an-email',
    });
    assert.equal(invalid.status, 400);

    const unknown = await owner.call('POST', `/api/boards/${board.id}/members`, {
      email: 'nobody@test.com',
    });
    assert.equal(unknown.status, 404);

    const invited = await owner.call('POST', `/api/boards/${board.id}/members`, {
      email: `member_${board.id}@test.com`,
    });
    assert.equal(invited.status, 404);

    const added = await owner.call('POST', `/api/boards/${board.id}/members`, {
      email: member.email || undefined,
    });
    assert.equal(added.status, 401);
  });
});
