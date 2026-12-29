-- The nightly reminder goes out at 10 pm in Malaysia, which is 14:00 UTC all year. Scheduling under the same name replaces the old time.
select cron.schedule('nightly reminder', '0 14 * * *', 'select private.push_send(false)');
