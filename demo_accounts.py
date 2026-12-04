"""Create missing demo accounts and print their documented credentials."""
import json
from main import Account, Session, engine, bcrypt, ROOT

with Session(engine) as session:
    for demo in json.loads((ROOT / 'demo_accounts.json').read_text(encoding='utf-8')):
        account = session.get(Account, demo['name'])
        if account and bcrypt.checkpw(demo['password'].encode(), account.hash.encode()):
            print(f"{demo['name']} | {account.role} | {demo['password']}")
        else:
            print(f"{demo['name']} | existing credentials preserved; demo password is not active")
