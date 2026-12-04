"""Run with python -m unittest test_exchange_workflow. Uses a temporary database."""
import importlib
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone


class ExchangeWorkflow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.folder = tempfile.mkdtemp(prefix='library-test-')
        source = Path(__file__).parent
        for name in ('main.py', 'seed.py', 'exchange_tools.py', 'demo_setup.py', 'demo_accounts.json'):
            shutil.copy(source / name, cls.folder)
        Path(cls.folder, 'static').mkdir()
        sys.path.insert(0, cls.folder)
        cls.m = importlib.import_module('main')
        cls.x = importlib.import_module('exchange_tools')
        from fastapi.testclient import TestClient
        cls.client = TestClient(cls.m.app)
        cls.client.__enter__()
        cls.auth = {}
        for name in ('ReaderA', 'ReaderB', 'Outsider', 'Moderator'):
            r = cls.client.post('/api/register', json=dict(name=name, city='Алматы', password='testing-password'))
            assert r.status_code == 201, r.text
            cls.auth[name] = {'Authorization': 'Bearer '+r.json()['access_token']}
        with cls.m.Session(cls.m.engine) as s:
            s.get(cls.m.Account, 'Moderator').role = 'admin'
            s.commit()

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None,None,None)
        cls.m.engine.dispose()
        cls.m.db.close()
        cls.m.migration.close()
        import gc
        gc.collect()
        sys.path.remove(cls.folder)
        shutil.rmtree(cls.folder)

    def call(self, method, url, who='ReaderA', **kwargs):
        return self.client.request(method,url,headers=self.auth[who],**kwargs)

    def proposal(self):
        genre=self.client.get('/api/categories').json()[0]
        b=self.call('POST','/api/books','ReaderB',json=dict(title='Test book',author='Author',genre=genre,city='Алматы',language='Русский',condition='Жақсы'))
        self.assertEqual(b.status_code,201,b.text)
        book=b.json()['id']
        r=self.call('POST',f'/api/books/{book}/requests',json={'offer':'My book'})
        self.assertEqual(r.status_code,201,r.text)
        return r.json()['id'],book

    def test_00_public_demo_logins_and_existing_password_preservation(self):
        import json
        demos=json.loads(Path(self.folder,'demo_accounts.json').read_text(encoding='utf-8'))
        for demo in demos:
            result=self.client.post('/api/token',data={'username':demo['name'],'password':demo['password']})
            self.assertEqual(result.status_code,200,result.text)
            headers={'Authorization':'Bearer '+result.json()['access_token']}
            self.assertEqual(self.client.get('/api/me',headers=headers).json()['role'],demo['role'])
        name=demos[0]['name']
        with self.m.Session(self.m.engine) as s:
            account=s.get(self.m.Account,name)
            original=account.hash
            account.hash=self.m.bcrypt.hashpw(b'changed-demo-password',self.m.bcrypt.gensalt()).decode()
            changed=account.hash
            s.commit()
        self.m.ensure_demo_accounts(Path(self.folder),Path(self.folder,'kitap_almasu.db'))
        with self.m.Session(self.m.engine) as s:
            account=s.get(self.m.Account,name)
            self.assertEqual(account.hash,changed)
            account.hash=original
            s.commit()

    def test_01_private_messages_and_notifications(self):
        i,_=self.proposal()
        self.assertEqual(self.call('GET',f'/api/exchanges/{i}/room','Outsider').status_code,403)
        self.assertEqual(self.call('POST',f'/api/exchanges/{i}/messages','Outsider',json={'body':'Secret?'}).status_code,403)
        self.assertEqual(self.call('POST',f'/api/exchanges/{i}/messages',json={'body':'Meet at the library'}).status_code,201)
        room=self.call('GET',f'/api/exchanges/{i}/room','ReaderB').json()
        self.assertEqual(room['messages'][0]['body'],'Meet at the library')
        self.assertIsNotNone(room['expires'])
        n=self.call('GET','/api/notifications','ReaderB').json()
        self.assertGreaterEqual(n['unread'],2)
        self.assertEqual(self.call('GET','/api/notifications','Outsider').json()['unread'],0)
        self.call('POST','/api/notifications/read','ReaderB')
        self.assertEqual(self.call('GET','/api/notifications','ReaderB').json()['unread'],0)

    def test_02_dispute_resume_and_dual_confirmation(self):
        i,book=self.proposal()
        self.assertEqual(self.call('PATCH',f'/api/requests/{i}?status=accepted','ReaderB').status_code,200)
        self.assertEqual(self.call('POST',f'/api/requests/{i}/confirm').status_code,200)
        d=self.call('POST',f'/api/exchanges/{i}/disputes',json={'body':'Need to clarify condition'})
        self.assertEqual(d.status_code,201,d.text)
        self.assertEqual(self.call('POST',f'/api/exchanges/{i}/disputes',json={'body':'duplicate'}).status_code,409)
        self.assertEqual(self.call('POST',f'/api/requests/{i}/confirm','ReaderB').status_code,409)
        url=f"/api/admin/disputes/{d.json()['id']}/resolve"
        self.assertEqual(self.call('POST',url,json={'action':'resume','body':'Agreed'}).status_code,403)
        self.assertEqual(self.call('POST',url,'Moderator',json={'action':'resume','body':'Both sides agreed'}).status_code,200)
        self.assertEqual(self.call('POST',f'/api/requests/{i}/confirm','ReaderB').json()['status'],'completed')
        self.assertEqual(self.client.get(f'/api/books/{book}').json()['owner'],'ReaderA')

    def test_03_dispute_cancellation_and_audit(self):
        i,book=self.proposal()
        self.call('PATCH',f'/api/requests/{i}?status=accepted','ReaderB')
        d=self.call('POST',f'/api/exchanges/{i}/disputes',json={'body':'Owner did not arrive'}).json()
        self.assertEqual(self.call('POST',f"/api/admin/disputes/{d['id']}/resolve",'Moderator',json={'action':'cancel','body':'Meeting cancelled after review'}).status_code,200)
        self.assertEqual(self.client.get(f'/api/books/{book}').json()['status'],'available')
        self.assertEqual(self.call('POST',f'/api/requests/{i}/confirm').status_code,409)
        self.assertEqual(self.call('GET','/api/admin/moderation').status_code,403)
        self.assertTrue(any(r['action']=='dispute_cancel' for r in self.call('GET','/api/admin/moderation','Moderator').json()['audit']))

    def test_04_restriction_and_release(self):
        i,book=self.proposal()
        url='/api/admin/restrictions/ReaderA'
        self.assertEqual(self.call('PUT',url,'Moderator',json={'days':7,'body':'Repeated missed meetings'}).status_code,200)
        self.assertEqual(self.call('POST',f'/api/books/{book}/requests',json={'offer':'Another'}).status_code,403)
        genre=self.client.get('/api/categories').json()[0]
        self.assertEqual(self.call('POST','/api/books',json=dict(title='Blocked',author='A',genre=genre,city='Алматы',language='Русский',condition='Жақсы')).status_code,403)
        self.assertEqual(self.call('POST',f'/api/exchanges/{i}/messages',json={'body':'I can still reply'}).status_code,201)
        self.assertEqual(self.call('PUT','/api/admin/restrictions/Moderator','Moderator',json={'days':7,'body':'Self restriction'}).status_code,409)
        self.call('PUT',url,'Moderator',json={'days':0,'body':'Restriction removed'})
        self.assertIsNone(self.call('GET','/api/notifications').json()['restriction'])

    def test_05_expiration_is_once_and_accepted_survives(self):
        i,book=self.proposal()
        j,other=self.proposal()
        self.call('PATCH',f'/api/requests/{j}?status=accepted','ReaderB')
        with self.m.Session(self.m.engine) as s:
            for exchange in (i,j):
                s.get(self.x.Deadline,exchange).expires=(datetime.now(timezone.utc)-timedelta(days=1)).isoformat()
            s.commit()
        self.m.expire_proposals();self.m.expire_proposals()
        self.assertEqual(self.call('GET',f'/api/exchanges/{i}/room').json()['status'],'expired')
        self.assertEqual(self.client.get(f'/api/books/{book}').json()['status'],'available')
        self.assertEqual(self.call('GET',f'/api/exchanges/{j}/room').json()['status'],'accepted')
        self.assertEqual(self.client.get(f'/api/books/{other}').json()['status'],'pending')
        items=self.call('GET','/api/notifications').json()['items']
        self.assertEqual(len([n for n in items if n['exchange']==i and n['kind']=='expired']),1)

    def test_06_direct_admin_cancel_resolves_open_dispute(self):
        i,book=self.proposal()
        self.call('PATCH',f'/api/requests/{i}?status=accepted','ReaderB')
        self.call('POST',f'/api/exchanges/{i}/disputes',json={'body':'Wrong edition offered'})
        url=f'/api/admin/exchanges/{i}/cancel'
        self.assertEqual(self.call('POST',url,json={'reason':'Attempt cancellation'}).status_code,403)
        self.assertEqual(self.call('POST',url,'Moderator',json={'reason':'Wrong edition confirmed'}).status_code,200)
        room=self.call('GET',f'/api/exchanges/{i}/room').json()
        self.assertEqual(room['disputes'][0]['status'],'cancel')
        self.assertIn('Wrong edition confirmed',room['message'])
        self.assertEqual(self.client.get(f'/api/books/{book}').json()['status'],'available')
        self.assertEqual(self.call('POST',url,'Moderator',json={'reason':'Repeat cancellation'}).status_code,409)
        events=self.call('GET','/api/admin/moderation','Moderator').json()['audit']
        self.assertTrue(any(e['action']=='cancel' and e['target']==str(i) for e in events))


if __name__ == '__main__':
    unittest.main()
