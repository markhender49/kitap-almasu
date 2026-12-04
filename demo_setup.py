"""Public coursework demo accounts; never replace an existing password or role."""
import json
import os
import sqlite3
import bcrypt


def ensure_demo_accounts(root, database):
    if os.environ.get('LIBRARY_DEMO_ACCOUNTS', '1') == '0':
        return
    accounts = json.loads((root / 'demo_accounts.json').read_text(encoding='utf-8'))
    connection = sqlite3.connect(database)
    try:
        with connection:
            for account in accounts:
                if not connection.execute('SELECT 1 FROM users WHERE name=?', (account['name'],)).fetchone():
                    continue
                if connection.execute('SELECT 1 FROM accounts WHERE name=?', (account['name'],)).fetchone():
                    continue
                password_hash = bcrypt.hashpw(account['password'].encode(), bcrypt.gensalt()).decode()
                connection.execute('INSERT OR IGNORE INTO accounts(name, hash, role) VALUES(?,?,?)',
                                   (account['name'], password_hash, account['role']))
    finally:
        connection.close()
