"""Create a consistent private SQLite backup, including accounts and exchange history."""
import argparse
from datetime import datetime
from pathlib import Path
import sqlite3


def backup(destination=None):
    root = Path(__file__).resolve().parent
    source = root / 'kitap_almasu.db'
    if not source.is_file():
        raise SystemExit('Database not found. Start the site first.')
    target = Path(destination).resolve() if destination else root / 'backups' / ('library-' + datetime.now().strftime('%Y%m%d-%H%M%S') + '.db')
    if target.exists():
        raise SystemExit('Destination already exists. Choose another filename.')
    target.parent.mkdir(parents=True, exist_ok=True)
    # Exclusive creation prevents accidental overwrite; SQLite backup handles live databases.
    target.touch(exist_ok=False)
    src = sqlite3.connect(source.as_uri() + '?mode=ro', uri=True)
    dst = sqlite3.connect(target)
    try:
        src.backup(dst)
        if dst.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
            raise RuntimeError('Backup integrity check failed')
    finally:
        dst.close()
        src.close()
    return target


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', help='New .db file outside the public repository')
    args = parser.parse_args()
    print(backup(args.output))
