\set ON_ERROR_STOP on

-- Synthetic accounts and a direct conversation. No production data is used.
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-000000000001','alice@example.test'),
 ('00000000-0000-0000-0000-000000000002','bob@example.test');

insert into public.profiles(id,email,username,display_name) values
 ('00000000-0000-0000-0000-000000000001','alice@example.test','alice_ci','Alice'),
 ('00000000-0000-0000-0000-000000000002','bob@example.test','bob_ci','Bob');

insert into public.conversations(id,type,created_by)
values ('10000000-0000-0000-0000-000000000001','direct','00000000-0000-0000-0000-000000000001');

insert into public.conversation_members(conversation_id,user_id)
values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001'),
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002');

insert into public.messages(id,conversation_id,sender_id,content)
values ('20000000-0000-0000-0000-000000000001',
        '10000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000001',
        'synthetic disappearing-message test');

-- Trigger must snapshot both conversation participants, and the sender view.
do $$
begin
  if (select count(*) from public.message_view_recipients
      where message_id='20000000-0000-0000-0000-000000000001') <> 2 then
    raise exception 'recipient snapshot did not capture both members';
  end if;
  if not exists (select 1 from public.message_views
      where message_id='20000000-0000-0000-0000-000000000001'
        and user_id='00000000-0000-0000-0000-000000000001'
        and expires_at is null) then
    raise exception 'sender view row was not created';
  end if;
end $$;

-- Bob can mark the message viewed and can read only Bob's expiry metadata.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select public.mark_message_viewed('20000000-0000-0000-0000-000000000001');
do $$
begin
  if (select count(*) from public.message_views
      where message_id='20000000-0000-0000-0000-000000000001') <> 1 then
    raise exception 'Bob must see exactly his own message-view row';
  end if;
  if has_table_privilege(current_user,'public.message_view_recipients','SELECT') then
    raise exception 'authenticated unexpectedly has SELECT on internal recipient snapshots';
  end if;
end $$;
reset role;

-- Alice sees only Alice's row; she cannot read Bob's view metadata.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
begin
  if (select count(*) from public.message_views
      where message_id='20000000-0000-0000-0000-000000000001') <> 1 then
    raise exception 'Alice must see exactly her own message-view row';
  end if;
end $$;
reset role;

-- The settings RPC must enforce membership and persist a supported mode.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select public.set_disappearing_mode('10000000-0000-0000-0000-000000000001','12h');
reset role;

do $$
begin
  if (select mode from public.conversation_disappearing_settings
      where conversation_id='10000000-0000-0000-0000-000000000001') <> '12h' then
    raise exception 'disappearing mode RPC did not persist 12h';
  end if;
  if not exists (select 1 from public.messages
      where conversation_id='10000000-0000-0000-0000-000000000001'
        and is_system=true and content like 'Chat retention changed%') then
    raise exception 'disappearing mode system message was not created';
  end if;
end $$;

-- Non-member calls must fail.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
begin
  begin
    perform public.mark_message_viewed('20000000-0000-0000-0000-000000000001');
    raise exception 'non-member mark_message_viewed unexpectedly succeeded';
  exception when others then
    if sqlerrm = 'non-member mark_message_viewed unexpectedly succeeded' then
      raise;
    end if;
  end;
end $$;
reset role;

select 'database migration + two-account RLS tests passed' as result;
