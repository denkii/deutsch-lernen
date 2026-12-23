-- Text messages are no longer wanted: remove the numbers, the queue, the iPhone link and their functions.
drop function if exists public.take_texts(text), public.set_text_relay(text, text), public.text_relay_info(), public.queue_text(uuid, text, text), public.queue_task_texts(uuid[], boolean);
drop function if exists private.set_text_relay(text, text), private.text_relay_info(), private.queue_text(uuid, text, text), private.queue_task_texts(uuid[], boolean);
drop table if exists public.learner_phones, private.text_queue, private.text_relay;
