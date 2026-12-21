import { createClient } from 'npm:@supabase/supabase-js@2';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceKey  = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

Deno.serve(async (_req) => {
  const supabase = createClient(supabaseUrl, serviceKey);
  const now = new Date().toISOString();

  // 查找所有到期的定时消息（状态为 pending 且 scheduled_at <= 当前时间）
  const { data, error: selErr } = await supabase
    .from('messages')
    .select('id')
    .eq('status', 'pending')
    .not('scheduled_at', 'is', null)
    .lte('scheduled_at', now);

  if (selErr) {
    return new Response(JSON.stringify({ error: selErr.message }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!data || data.length === 0) {
    return new Response(JSON.stringify({ promoted: 0 }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }

  const ids = data.map((r: { id: string }) => r.id);
  const { error: updErr } = await supabase
    .from('messages')
    .update({ status: 'sent', sent_at: now })
    .in('id', ids);

  if (updErr) {
    return new Response(JSON.stringify({ error: updErr.message }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ promoted: ids.length, ids }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  });
});
