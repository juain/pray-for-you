// The client must be a signed-in Supabase client using the publishable key.
export async function savePrayer(client, { id = null, text, scope = 'common', urgent = false, groups = [] }) {
  if (typeof text !== 'string' || !text.trim() || text.trim().length > 4000) throw new Error('기도제목을 입력해 주세요.');
  if (!['common', 'private', 'groups'].includes(scope) || !Array.isArray(groups) || (scope === 'groups' ? groups.length === 0 : groups.length !== 0)) throw new Error('공유 범위를 확인해 주세요.');
  const { data, error } = await client.rpc('save_prayer', {
    prayer_id: id, prayer_content: text.trim(), prayer_scope: scope,
    prayer_urgent: !!urgent, group_ids: groups,
  });
  if (error) throw new Error('기도제목을 저장하지 못했어요. 다시 시도해 주세요.', { cause: error });
  if (!data) throw new Error('저장 결과를 확인하지 못했어요.');
  return data;
}
