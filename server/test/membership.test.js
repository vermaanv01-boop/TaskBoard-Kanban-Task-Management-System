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
let memberEmail;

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

  memberEmail = `member_${stamp}@test.com`;
  const memberAccount = await register('Member Two', memberEmail);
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
    assert.equal(columns.length, 3);
    assert.deepEqual(
      columns.map((column) => column.title),
      ['To Do', 'In Progress', 'Done']
    );
  });

  await t.test('board is visible only to its owner before sharing', async () => {
    const ownerBoards = await owner.call('GET', '/api/boards');
    assert.equal(ownerBoards.status, 200);
    assert.ok(ownerBoards.data.boards.some((b) => b.id === board.id));

    const memberBoards = await member.call('GET', '/api/boards');
    assert.equal(memberBoards.status, 200);
    assert.ok(!memberBoards.data.boards.some((b) => b.id === board.id));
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

    const added = await owner.call('POST', `/api/boards/${board.id}/members`, {
      email: memberEmail.toUpperCase(),
    });
    assert.equal(added.status, 201, JSON.stringify(added.data));
    assert.equal(added.data.member.id, memberId);
    assert.equal(added.data.member.role, 'member');
    assert.equal(added.data.members.length, 2);

    const duplicate = await owner.call('POST', `/api/boards/${board.id}/members`, {
      email: memberEmail,
    });
    assert.equal(duplicate.status, 409);
  });

  await t.test('member sees the shared board and member details', async () => {
    const boards = await member.call('GET', '/api/boards');
    assert.equal(boards.status, 200);
    const shared = boards.data.boards.find((b) => b.id === board.id);
    assert.ok(shared);
    assert.equal(shared.members.length, 2);

    const detail = await member.call('GET', `/api/boards/${board.id}`);
    assert.equal(detail.status, 200);
    const roles = Object.fromEntries(detail.data.board.members.map((m) => [m.id, m.role]));
    assert.equal(roles[ownerId], 'owner');
    assert.equal(roles[memberId], 'member');
    const invited = detail.data.board.members.find((m) => m.id === memberId);
    assert.equal(invited.email, memberEmail);
    assert.ok(invited.name);
  });

  await t.test('members can manage columns, tags and tasks', async () => {
    const newColumn = await member.call('POST', `/api/boards/${board.id}/columns`, {
      title: 'Member Column',
    });
    assert.equal(newColumn.status, 201, JSON.stringify(newColumn.data));
    const columnId = newColumn.data.column.id;

    const renamed = await member.call(
      'PATCH',
      `/api/boards/${board.id}/columns/${columnId}`,
      { title: 'Member Column Renamed' }
    );
    assert.equal(renamed.status, 200);
    assert.equal(renamed.data.column.title, 'Member Column Renamed');

    const tag = await member.call('POST', `/api/boards/${board.id}/tags`, {
      name: 'member-tag',
      color: '#22c55e',
    });
    assert.equal(tag.status, 201);

    const task = await member.call('POST', '/api/tasks', {
      columnId,
      title: 'Member task',
      priority: 'high',
    });
    assert.equal(task.status, 201, JSON.stringify(task.data));
    const taskId = task.data.task.id;

    const updated = await member.call('PATCH', `/api/tasks/${taskId}`, {
      title: 'Member task updated',
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.task.title, 'Member task updated');

    const moved = await member.call('PATCH', `/api/tasks/${taskId}/move`, {
      columnId: columns[0].id,
      position: 0,
    });
    assert.equal(moved.status, 200);
    assert.equal(moved.data.task.column_id, columns[0].id);

    assert.equal((await member.call('DELETE', `/api/tasks/${taskId}`)).status, 204);
    assert.equal(
      (await member.call('DELETE', `/api/boards/${board.id}/columns/${columnId}`)).status,
      204
    );
    assert.equal(
      (await member.call('DELETE', `/api/boards/${board.id}/tags/${tag.data.tag.id}`)).status,
      204
    );
  });

  await t.test('members cannot perform owner-only actions', async () => {
    assert.equal(
      (await member.call('PATCH', `/api/boards/${board.id}`, { title: 'Member rename' })).status,
      403
    );
    assert.equal((await member.call('DELETE', `/api/boards/${board.id}`)).status, 403);
    assert.equal(
      (await member.call('POST', `/api/boards/${board.id}/members`, { email: 'x@y.com' })).status,
      403
    );
    assert.equal(
      (await member.call('DELETE', `/api/boards/${board.id}/members/${ownerId}`)).status,
      403
    );
  });

  await t.test('owner cannot remove themselves or unknown members', async () => {
    assert.equal(
      (await owner.call('DELETE', `/api/boards/${board.id}/members/${ownerId}`)).status,
      400
    );
    assert.equal(
      (await owner.call('DELETE', `/api/boards/${board.id}/members/${outsiderId}`)).status,
      404
    );
    assert.equal(
      (await owner.call('DELETE', `/api/boards/${board.id}/members/not-a-number`)).status,
      400
    );
  });

  await t.test('owner can remove a member and access is revoked', async () => {
    const removed = await owner.call('DELETE', `/api/boards/${board.id}/members/${memberId}`);
    assert.equal(removed.status, 204);

    const boards = await member.call('GET', '/api/boards');
    assert.ok(!boards.data.boards.some((b) => b.id === board.id));
    assert.equal((await member.call('GET', `/api/boards/${board.id}`)).status, 404);
    assert.equal(
      (
        await member.call('POST', '/api/tasks', {
          columnId: columns[0].id,
          title: 'Removed member task',
        })
      ).status,
      404
    );

    const detail = await owner.call('GET', `/api/boards/${board.id}`);
    assert.equal(detail.status, 200);
    assert.deepEqual(
      detail.data.board.members.map((m) => m.id),
      [ownerId]
    );
  });
});
