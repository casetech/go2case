"""Create an admin account, or reset an existing admin's password.

    python -m app.create_admin admin@go2case.com
"""

import argparse
import getpass
import sys

from sqlalchemy import func, select

from .database import Base, SessionLocal, engine
from .models import AdminUser
from .security import hash_password


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("email")
    args = parser.parse_args()

    password = getpass.getpass("Password (12+ characters): ")
    if len(password) < 12:
        print("Password must be at least 12 characters.", file=sys.stderr)
        return 1
    if password != getpass.getpass("Repeat password: "):
        print("Passwords don't match.", file=sys.stderr)
        return 1

    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        admin = db.scalar(select(AdminUser).where(func.lower(AdminUser.email) == args.email.lower()))
        if admin:
            admin.password_hash = hash_password(password)
            action = "Password reset for"
        else:
            db.add(AdminUser(email=args.email, password_hash=hash_password(password)))
            action = "Created admin"
        db.commit()
    print(f"{action} {args.email}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
