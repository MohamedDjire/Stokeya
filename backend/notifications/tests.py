from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase

from companies.models import Company
from notifications.models import PushDevice
from notifications.push import ORDERS_CHANNEL, ORDERS_SOUND, send_push_to_users


class PushPayloadTests(TestCase):
    def setUp(self):
        company = Company.objects.create(name='Test', slug='test')
        self.user = get_user_model().objects.create_user(
            username='a@b.c', email='a@b.c', password='x' * 10, company=company,
        )
        PushDevice.objects.create(user=self.user, token='ExponentPushToken[abc]', platform='android')

    @mock.patch('notifications.push.requests.post')
    def test_push_is_sent_now_with_sound_channel_and_badge(self, post):
        post.return_value = mock.Mock(ok=True, json=lambda: {'data': [{'status': 'ok'}]})
        send_push_to_users([self.user], title='T', body='B', data={'order_id': 1}, badge=3)
        self.assertEqual(post.call_count, 1)
        message = post.call_args.kwargs['json'][0]
        self.assertEqual(message['channelId'], ORDERS_CHANNEL)
        self.assertEqual(message['sound'], ORDERS_SOUND)
        self.assertEqual(message['badge'], 3)
        self.assertEqual(message['priority'], 'high')
