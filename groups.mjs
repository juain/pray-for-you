export async function createGroup(client, userId, name) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 100) throw new Error('그룹 이름을 입력해 주세요.');
  // The leader membership is added by a trigger; INSERT RETURNING cannot see it in the same statement.
  const { error } = await client.from('groups').insert({ name: trimmed, leader_id: userId });
  if (error) throw new Error('그룹을 만들지 못했어요. 다시 시도해 주세요.', { cause: error });
}
export async function renameGroup(client, id, name) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 100) throw new Error('그룹 이름을 입력해 주세요.');
  const { data, error } = await client.from('groups').update({ name: trimmed }).eq('id', id).select('id');
  if (error || !data?.length) throw new Error('그룹 이름을 바꾸지 못했어요. 다시 시도해 주세요.', { cause: error });
}
export async function joinGroup(client, code) {
  const value = code.trim();
  if (!value || value.length > 100) throw new Error('초대 코드를 확인해 주세요.');
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
  const { data, error } = await client.rpc(uuid ? 'join_group' : 'join_group_by_code', uuid ? { invite: value } : { code: value });
  if (error || !data) throw new Error('참여하지 못했어요. 초대 코드와 유효기간을 확인해 주세요.', { cause: error });
  return data;
}
export async function inviteGroup(client, id) {
  const { data, error } = await client.rpc('create_short_group_invite', { target: id });
  if (error || !data?.token || !data?.code) throw new Error('초대 코드를 만들지 못했어요.', { cause: error });
  return data;
}
