export async function ensureProfile(client, userId, existing) {
  if (existing) return existing;

  const alias = '기도하는 사람 ' + crypto.randomUUID().slice(0, 4).toUpperCase();
  const {error: insertError} = await client.from('profiles').upsert(
    {id: userId, display_name: alias},
    {onConflict: 'id', ignoreDuplicates: true}
  );
  if (insertError) throw insertError;

  const {data, error} = await client.from('profiles')
    .select('display_name').eq('id', userId).maybeSingle();
  if (error || !data) throw error || new Error('profile unavailable');
  return data;
}
