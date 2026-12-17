"""The standard Case Technologies course catalog.

Added automatically when a site has no courses yet (see main.py), and on demand with:
    python -m app.seed_courses
which adds any of these that are missing (matched by title) and leaves existing courses alone.
Prices and dates are left empty ("Contact us" / "Date to be arranged"): set them in Admin > Courses.
"""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .database import Base, SessionLocal, engine
from .models import Course

DEFAULT_COURSES = [
    {
        "title": "CompTIA Security+",
        "category": "Cyber Security",
        "summary": "Prepare for the CompTIA Security+ certification, the baseline security credential for DoD 8140 roles.",
        "description": (
            "Who it's for: IT and engineering staff who need a recognized security certification, "
            "including people filling DoD 8140 / 8570 positions.\n\n"
            "What's covered:\n"
            "- Threats, attacks and vulnerabilities\n"
            "- Security architecture and secure design\n"
            "- Identity, access management and cryptography\n"
            "- Security operations and incident response\n"
            "- Governance, risk and compliance\n\n"
            "Includes exam preparation and practice questions."
        ),
    },
    {
        "title": "AWS Cloud",
        "category": "Cloud",
        "summary": "Hands-on Amazon Web Services fundamentals for teams moving workloads to the cloud.",
        "description": (
            "Who it's for: developers, administrators and project leads working with AWS.\n\n"
            "What's covered:\n"
            "- Core services: EC2, S3, VPC, IAM, RDS and Lambda\n"
            "- Designing secure, highly available architectures\n"
            "- Cost management and the shared responsibility model\n"
            "- Working in AWS GovCloud and with FedRAMP-authorized services\n\n"
            "A solid foundation for the AWS Certified Cloud Practitioner and Solutions Architect exams."
        ),
    },
    {
        "title": "Building Projects with Claude",
        "category": "AI",
        "summary": "Use Claude, Anthropic's AI assistant, to plan, build and ship real software and documents faster.",
        "description": (
            "Who it's for: engineers, analysts and project teams who want to put AI to work safely.\n\n"
            "What's covered:\n"
            "- Writing effective prompts and giving Claude the right context\n"
            "- Building and reviewing code with Claude\n"
            "- Automating documents, research and data analysis\n"
            "- Using AI responsibly with sensitive and government information\n\n"
            "Participants build a small project end to end during the course."
        ),
    },
    {
        "title": "Terraform",
        "category": "Cloud",
        "summary": "Infrastructure as code with Terraform: provision and manage cloud environments repeatably.",
        "description": (
            "Who it's for: cloud and DevOps engineers who manage infrastructure.\n\n"
            "What's covered:\n"
            "- Terraform language, providers and state\n"
            "- Modules and reusable infrastructure\n"
            "- Workflows for teams: remote state, plans and reviews\n"
            "- Managing AWS environments and CI/CD integration\n\n"
            "Hands-on labs throughout."
        ),
    },
    {
        "title": "Linux",
        "category": "Systems",
        "summary": "Practical Linux administration for engineers who run servers and cloud workloads.",
        "description": (
            "Who it's for: anyone who works on Linux servers, from new administrators to developers.\n\n"
            "What's covered:\n"
            "- The command line, files and permissions\n"
            "- Users, packages, services and logs\n"
            "- Networking, SSH and basic hardening\n"
            "- Shell scripting and automation\n\n"
            "Hands-on labs on real servers."
        ),
    },
]


def add_missing_courses(db: Session) -> list[str]:
    """Add any default course whose title isn't on the site yet. Returns the titles added."""
    existing = {t.lower() for t in db.scalars(select(Course.title))}
    added = []
    for order, data in enumerate(DEFAULT_COURSES):
        if data["title"].lower() in existing:
            continue
        db.add(Course(**data, price_note="per person", is_published=True, sort_order=(order + 1) * 10))
        added.append(data["title"])
    if added:
        db.commit()
    return added


def seed_if_empty(db: Session) -> list[str]:
    if db.scalar(select(func.count()).select_from(Course)):
        return []
    return add_missing_courses(db)


def main() -> int:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        added = add_missing_courses(db)
    print("Added: " + ", ".join(added) if added else "All default courses are already on the site.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
